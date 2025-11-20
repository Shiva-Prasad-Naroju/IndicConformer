  // 🔥 DEFAULT DECODER UPDATED TO RNNT
  const API_URL = "http://172.18.69.14/transcribe";
  const params = { language: "te", decoder: "rnnt" };

  const uploadArea = document.getElementById("uploadArea");
  const browseBtn = document.getElementById("browseBtn");
  const fileInput = document.getElementById("fileInput");
  const uploadBtn = document.getElementById("uploadBtn");
  const uploadStatus = document.getElementById("uploadStatus");

  const micButton = document.getElementById("micButton");
  const recordStatus = document.getElementById("recordStatus");

  const resultBox = document.getElementById("result");

  let selectedFile = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let audioContext = null;
  let analyser = null;
  let dataArray = null;
  let animationFrameId = null;
  let audioStream = null;
  const waveform = document.getElementById("waveform");
  const WAVEFORM_BARS = 40;

  // Initialize waveform bars
  for (let i = 0; i < WAVEFORM_BARS; i++) {
      const bar = document.createElement("div");
      bar.className = "wave-bar silent";
      waveform.appendChild(bar);
  }

  const buildUrl = () => {
      const search = new URLSearchParams(params);
      return `${API_URL}?${search}`;
  };

  const updateWaveform = () => {
      if (!analyser || !dataArray) {
          // Show linear/flat bars when no audio
          const bars = waveform.querySelectorAll(".wave-bar");
          bars.forEach(bar => {
              bar.classList.add("silent");
              bar.style.height = "4px";
          });
          return;
      }

      analyser.getByteFrequencyData(dataArray);
      const bars = waveform.querySelectorAll(".wave-bar");
      const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
      const threshold = 5; // Minimum threshold to consider as "detecting"

      bars.forEach((bar, i) => {
          const index = Math.floor((i / WAVEFORM_BARS) * dataArray.length);
          const value = dataArray[index] || 0;
          const normalizedValue = (value / 255) * 100;
          
          if (average > threshold && value > threshold) {
              // Words detected - show animated waves
              bar.classList.remove("silent");
              const height = Math.max(8, normalizedValue);
              bar.style.height = `${height}%`;
          } else {
              // No words detected - show linear/flat
              bar.classList.add("silent");
              bar.style.height = "4px";
          }
      });

      animationFrameId = requestAnimationFrame(updateWaveform);
  };

  const stopWaveform = () => {
      if (animationFrameId) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = null;
      }
      // Reset to linear
      const bars = waveform.querySelectorAll(".wave-bar");
      bars.forEach(bar => {
          bar.classList.add("silent");
          bar.style.height = "4px";
      });
  };

  const setResult = (text, err = false) => {
      resultBox.style.background = err ? "#7f1d1d" : "#0f172a";
      resultBox.textContent = text;
  };

  const sendToApi = async (blob, filename, isRecording = false) => {
      uploadBtn.disabled = true;
      uploadStatus.textContent = "Sending...";
      if (isRecording) {
          recordStatus.textContent = "Processing...";
      }

      try {
          const formData = new FormData();
          formData.append("audio", blob, filename);

          const res = await fetch(buildUrl(), {
              method: "POST",
              body: formData
          });

          if (!res.ok) {
              throw new Error(await res.text());
          }

          const data = await res.json();
          const transcription = data.transcription || JSON.stringify(data, null, 2);
          setResult(transcription);
          uploadStatus.textContent = "Completed";
          if (isRecording) {
              recordStatus.textContent = "Transcription complete!";
          }
      } catch (e) {
          setResult(e.message, true);
          uploadStatus.textContent = "Error";
          if (isRecording) {
              recordStatus.textContent = "Error occurred";
          }
      } finally {
          uploadBtn.disabled = !selectedFile;
      }
  };

  browseBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
      selectedFile = fileInput.files[0];
      uploadBtn.disabled = !selectedFile;
      uploadStatus.textContent = selectedFile ? `Ready: ${selectedFile.name}` : "";
  });

  // Drag and drop handlers
  uploadArea.addEventListener("dragover", (e) => {
      e.preventDefault();
      uploadArea.classList.add("dragover");
  });

  uploadArea.addEventListener("dragleave", () => {
      uploadArea.classList.remove("dragover");
  });

  uploadArea.addEventListener("drop", (e) => {
      e.preventDefault();
      uploadArea.classList.remove("dragover");
      const files = e.dataTransfer.files;
      if (files.length > 0 && files[0].type.startsWith("audio/")) {
          selectedFile = files[0];
          uploadBtn.disabled = false;
          uploadStatus.textContent = `Ready: ${selectedFile.name}`;
      }
  });

  uploadBtn.addEventListener("click", async () => {
      if (!selectedFile) return;
      await sendToApi(selectedFile, selectedFile.name);
  });

  const requestMic = () => navigator.mediaDevices.getUserMedia({ audio: true });

  micButton.addEventListener("click", async () => {
      if (mediaRecorder?.state === "recording") {
          mediaRecorder.stop();
          if (audioStream) {
              audioStream.getTracks().forEach(t => t.stop());
              audioStream = null;
          }
          if (audioContext) {
              audioContext.close();
              audioContext = null;
              analyser = null;
              dataArray = null;
          }
          stopWaveform();
          return;
      }

      try {
          const stream = await requestMic();
          audioStream = stream;
          recordedChunks = [];
          mediaRecorder = new MediaRecorder(stream);

          // Setup audio analysis for waveform
          audioContext = new (window.AudioContext || window.webkitAudioContext)();
          analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          const source = audioContext.createMediaStreamSource(stream);
          source.connect(analyser);
          dataArray = new Uint8Array(analyser.frequencyBinCount);
          updateWaveform();

          mediaRecorder.ondataavailable = e => recordedChunks.push(e.data);
          mediaRecorder.onstop = async () => {
              if (audioStream) {
                  audioStream.getTracks().forEach(t => t.stop());
                  audioStream = null;
              }
              if (audioContext) {
                  audioContext.close();
                  audioContext = null;
                  analyser = null;
                  dataArray = null;
              }
              stopWaveform();
              micButton.classList.remove("recording");
              
              // Auto-send recording when stopped
              if (recordedChunks.length > 0) {
                  const blob = new Blob(recordedChunks, { type: "audio/webm" });
                  await sendToApi(blob, "recording.webm", true);
                  recordedChunks = []; // Clear after sending
              } else {
                  recordStatus.textContent = "No audio recorded";
              }
          };

          mediaRecorder.start();
          micButton.classList.add("recording");
          recordStatus.textContent = "Recording... tap again to stop.";
      } catch (e) {
          recordStatus.textContent = e.message;
          stopWaveform();
      }
  });