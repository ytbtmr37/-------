/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from '@google/genai';

// --- Types ---
interface Segment {
  text: string;
  start_time: number;
  end_time: number;
}

// --- State ---
let mediaRecorder: MediaRecorder | null = null;
let audioChunks: Blob[] = [];
let audioBlob: Blob | null = null;
let isRecording = false;
let currentPlayingCard: HTMLElement | null = null;
let audioTimeout: number | null = null;

// --- DOM Elements ---
const recordButton = document.getElementById('recordButton') as HTMLButtonElement;
const buttonLabel = document.getElementById('buttonLabel') as HTMLSpanElement;
const fileInput = document.getElementById('fileInput') as HTMLInputElement;
const fileUploadLabel = document.querySelector('.file-upload-label') as HTMLLabelElement;
const statusEl = document.getElementById('status') as HTMLParagraphElement;
const resultsEl = document.getElementById('results') as HTMLDivElement;
const audioPlayer = document.getElementById('audioPlayer') as HTMLAudioElement;


// --- Gemini AI Setup ---
// Vite uses import.meta.env for environment variables accessible in client-side code.
// Variables must be prefixed with VITE_ in the .env file (e.g., VITE_API_KEY).
const API_KEY = import.meta.env.VITE_API_KEY; 
if (!API_KEY) {
  setStatus('لم يتم تعيين مفتاح API. يرجى ضبطه في ملف .env بالاسم VITE_API_KEY.');
  console.error('VITE_API_KEY environment variable not set. Please create a .env file with VITE_API_KEY=YOUR_API_KEY');
  // تعطيل الأزرار إذا كان مفتاح API مفقودًا لمنع الأخطاء.
  recordButton.disabled = true; 
  fileInput.disabled = true;
  fileUploadLabel.setAttribute('aria-disabled', 'true');
  // لا ترمي خطأ هنا، بل قم بتسجيل الخطأ وتعطيل الوظائف
  // throw new Error('VITE_API_KEY environment variable not set'); 
  // يجب أن تتوقف عن التنفيذ إذا كان مفتاح API حرجًا لعمل التطبيق
  // يمكنك إضافة return; هنا إذا أردت منع أي محاولة لاستخدام AI بدون مفتاح
  // ولكن بما أننا قمنا بتعطيل الأزرار، قد لا يكون ذلك ضروريًا إلا إذا كان هناك كود آخر يعتمد عليه.
}
const ai = new GoogleGenAI({ apiKey: API_KEY });

const transcriptionSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      text: {
        type: Type.STRING,
        description: 'The transcribed sentence.',
      },
      start_time: {
        type: Type.NUMBER,
        description: 'The start time of the sentence in seconds, with millisecond precision.',
      },
      end_time: {
        type: Type.NUMBER,
        description: 'The end time of the sentence in seconds, with millisecond precision.',
      },
    },
    required: ['text', 'start_time', 'end_time'],
  },
};

/**
 * Converts a Blob to a base64 encoded string.
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        const base64String = reader.result.split(',')[1];
        resolve(base64String);
      } else {
        reject(new Error('Failed to read blob as a string'));
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Updates the UI status message and button states.
 */
function setStatus(message: string, isLoading = false) {
  statusEl.textContent = message;
  // تأكد من عدم تمكين الأزرار إذا كان مفتاح API مفقودًا
  if (!API_KEY) {
    recordButton.disabled = true;
    fileInput.disabled = true;
    fileUploadLabel.setAttribute('aria-disabled', 'true');
    return;
  }
  recordButton.disabled = isLoading;
  fileInput.disabled = isLoading;
  fileUploadLabel.setAttribute('aria-disabled', isLoading.toString());
}

/**
 * Renders the transcription segments as cards in the UI.
 */
function renderResults(segments: Segment[]) {
  resultsEl.innerHTML = '';
  if (segments.length === 0) {
    setStatus('لم يتمكن الذكاء الاصطناعي من تحويل الصوت. حاول مرة أخرى.');
    return;
  }
  
  segments.forEach((segment) => {
    const card = document.createElement('div');
    card.className = 'segment-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.dataset.startTime = segment.start_time.toString();
    card.dataset.endTime = segment.end_time.toString();

    const timestamp = document.createElement('div');
    timestamp.className = 'timestamp';
    const formatTime = (time: number) => {
      const minutes = Math.floor(time / 60).toString().padStart(2, '0');
      const seconds = Math.floor(time % 60).toString().padStart(2, '0');
      return `${minutes}:${seconds}`;
    };
    timestamp.textContent = `[${formatTime(segment.start_time)} - ${formatTime(segment.end_time)}]`;

    const text = document.createElement('p');
    text.className = 'text';
    text.textContent = segment.text;

    card.appendChild(timestamp);
    card.appendChild(text);

    card.addEventListener('click', () => playSegment(card, segment.start_time, segment.end_time));
    card.addEventListener('keydown', (e) => {
        if(e.key === 'Enter' || e.key === ' ') {
            playSegment(card, segment.start_time, segment.end_time);
        }
    });

    resultsEl.appendChild(card);
  });
}

/**
 * Plays a specific segment of the recorded audio.
 */
function playSegment(card: HTMLElement, startTime: number, endTime: number) {
    if (!audioBlob) return;

    if (currentPlayingCard) {
        currentPlayingCard.classList.remove('playing');
    }
    if (audioTimeout) {
        clearTimeout(audioTimeout);
    }

    currentPlayingCard = card;
    card.classList.add('playing');
    
    audioPlayer.src = URL.createObjectURL(audioBlob);
    audioPlayer.currentTime = startTime;
    audioPlayer.play();

    const duration = (endTime - startTime) * 1000;
    audioTimeout = window.setTimeout(() => {
        audioPlayer.pause();
        card.classList.remove('playing');
        currentPlayingCard = null;
    }, duration);
}

/**
 * Calls the Gemini API to transcribe the audio.
 */
async function transcribeAudio() {
  if (!audioBlob) return;
  
  // تأكد من أن مفتاح API موجود قبل محاولة إجراء مكالمة API
  if (!API_KEY) {
    setStatus('مفتاح API مفقود، لا يمكن إجراء التحويل.');
    return;
  }

  setStatus('جاري تحويل الصوت...', true);
  resultsEl.innerHTML = '';

  try {
    const base64Audio = await blobToBase64(audioBlob);
    
    const audioPart = {
      inlineData: {
        mimeType: audioBlob.type,
        data: base64Audio,
      },
    };
    
    const textPart = {
      text: `Transcribe the provided audio recording. The language is Arabic. Segment the transcription into sentences based on pauses. For each sentence, provide the start and end time in seconds. Please provide the output in JSON format using the provided schema.`,
    };

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [audioPart, textPart] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: transcriptionSchema,
      }
    });

    const jsonString = response.text;
    const segments: Segment[] = JSON.parse(jsonString);
    renderResults(segments);
    setStatus('اكتمل التحويل. انقر على أي بطاقة للاستماع.');

  } catch (error) {
    console.error('Error during transcription:', error);
    setStatus(`حدث خطأ: ${error instanceof Error ? error.message : String(error)}`);
    resultsEl.innerHTML = '';
  }
}

/**
 * Stops the recording, processes the audio, and sends it for transcription.
 */
function stopRecording() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }
}

/**
 * Starts the audio recording process.
 */
async function startRecording() {
  // تحقق مرة أخرى من مفتاح API قبل محاولة بدء التسجيل
  if (!API_KEY) {
    setStatus('مفتاح API مفقود، لا يمكن بدء التسجيل.');
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    isRecording = true;
    audioChunks = [];
    resultsEl.innerHTML = '';
    audioBlob = null;
    if (currentPlayingCard) {
        currentPlayingCard.classList.remove('playing');
    }
    if (audioTimeout) {
        clearTimeout(audioTimeout);
    }
    audioPlayer.pause();

    recordButton.classList.add('recording');
    recordButton.setAttribute('aria-label', 'إيقاف التسجيل');
    buttonLabel.textContent = 'إيقاف التسجيل';
    setStatus('... جاري التسجيل', true);

    mediaRecorder = new MediaRecorder(stream);
    
    mediaRecorder.ondataavailable = (event) => {
      audioChunks.push(event.data);
    };

    mediaRecorder.onstop = () => {
      isRecording = false;
      recordButton.classList.remove('recording');
      recordButton.setAttribute('aria-label', 'بدء التسجيل');
      buttonLabel.textContent = 'بدء التسجيل';
      setStatus('تم إيقاف التسجيل، جاري المعالجة...');

      audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
      transcribeAudio();
      stream.getTracks().forEach(track => track.stop());
    };

    mediaRecorder.start();
  } catch (error) {
    console.error('Error accessing microphone:', error);
    setStatus('لم يتمكن من الوصول إلى الميكروفون. يرجى السماح بالوصول.');
    isRecording = false;
      recordButton.classList.remove('recording');
      recordButton.setAttribute('aria-label', 'بدء التسجيل');
      buttonLabel.textContent = 'بدء التسجيل';
  }
}

/**
 * Handles the file upload event.
 */
async function handleFileUpload(event: Event) {
    // تحقق مرة أخرى من مفتاح API قبل محاولة معالجة الملف
    if (!API_KEY) {
      setStatus('مفتاح API مفقود، لا يمكن معالجة الملف.');
      return;
    }

    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];

    if (!file) {
        return;
    }
    
    // Reset UI state
    resultsEl.innerHTML = '';
    audioBlob = null;
    if (currentPlayingCard) {
        currentPlayingCard.classList.remove('playing');
    }
    if (audioTimeout) {
        clearTimeout(audioTimeout);
    }
    audioPlayer.pause();
    
    // Create a blob from the file
    audioBlob = new Blob([file], { type: file.type });

    // Start transcription
    await transcribeAudio();
    
    // Reset the file input so the user can upload the same file again
    target.value = '';
}

/**
 * Main function to set up event listeners.
 */
function main() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus('متصفحك لا يدعم تسجيل الصوت.');
    recordButton.disabled = true;
  }

  recordButton.addEventListener('click', () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  });

  fileInput.addEventListener('change', handleFileUpload);
  fileUploadLabel.addEventListener('keydown', (e) => {
    if(e.key === 'Enter' || e.key === ' ') {
        fileInput.click();
    }
  });
}

main();