// start-server.js
import { exec } from 'child_process';

// Specify the directory where your built project is located
const buildDirectory = 'dist';
// Specify the port you want to serve on
const port = 3000; // هذا هو المنفذ الذي تستخدمه حاليًا، يمكنك تغييره إذا أردت

// Command to start the 'serve' utility
// Using 'npx' ensures 'serve' is found even if not globally installed,
// or to use the version from node_modules if available.
const command = `npx serve ${buildDirectory} -l ${port}`;

console.log(`Starting production server for Audio Transcriber: ${command}`);

// Execute the command
const child = exec(command, (error, stdout, stderr) => {
    if (error) {
        console.error(`exec error: ${error}`);
        return;
    }
    // يمكن التعليق على السطور التالية لتقليل إخراج السجل
    // console.log(`stdout: ${stdout}`);
    // console.error(`stderr: ${stderr}`);
});

// Log output from the serve process
child.stdout.on('data', (data) => {
    process.stdout.write(data);
});

child.stderr.on('data', (data) => {
    process.stderr.write(data);
});

// Keep the process alive
child.on('exit', (code) => {
    console.log(`Serve process exited with code ${code}`);
    if (code !== 0) {
        console.error(`Server exited with error code ${code}. Consider checking logs.`);
        // هنا يمكنك إضافة منطق لإعادة التشغيل إذا لزم الأمر،
        // لكن لغرض التشغيل التلقائي البسيط، يكفي أن نعرف أنه توقف.
    }
});