/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { GoogleGenAI } from "@google/genai";
import { useDropzone } from 'react-dropzone';
import { 
  Upload, 
  Video, 
  Loader2, 
  Play, 
  Image as ImageIcon, 
  AlertCircle,
  Key,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Extend window interface for AI Studio
declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

const LOADING_MESSAGES = [
  "Analyzing your image...",
  "Imagining the motion...",
  "Consulting the Veo oracle...",
  "Rendering cinematic frames...",
  "Adding a touch of magic...",
  "Almost there, polishing the pixels...",
  "Finalizing your masterpiece..."
];

export default function App() {
  const [image, setImage] = useState<{ file: File; preview: string } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [hasKey, setHasKey] = useState<boolean | null>(null);

  // Polling interval ref
  const pollingInterval = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    checkApiKey();
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isGenerating) {
      interval = setInterval(() => {
        setLoadingMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
      }, 4000);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);

  const checkApiKey = async () => {
    try {
      const selected = await window.aistudio.hasSelectedApiKey();
      setHasKey(selected);
    } catch (err) {
      console.error("Failed to check API key:", err);
      setHasKey(false);
    }
  };

  const handleOpenKeySelector = async () => {
    try {
      await window.aistudio.openSelectKey();
      setHasKey(true); // Assume success as per guidelines
    } catch (err) {
      console.error("Failed to open key selector:", err);
    }
  };

  const onDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      setImage({
        file,
        preview: URL.createObjectURL(file)
      });
      setError(null);
      setVideoUrl(null);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [] },
    multiple: false
  } as any);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = (reader.result as string).split(',')[1];
        resolve(base64String);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const generateVideo = async () => {
    if (!image) return;
    
    setIsGenerating(true);
    setError(null);
    setVideoUrl(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const base64Image = await fileToBase64(image.file);

      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt || 'Animate this image with natural, cinematic motion',
        image: {
          imageBytes: base64Image,
          mimeType: image.file.type,
        },
        config: {
          numberOfVideos: 1,
          resolution: '720p',
          aspectRatio: '16:9'
        }
      });

      // Polling
      while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, 10000));
        operation = await ai.operations.getVideosOperation({ operation: operation });
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      if (downloadLink) {
        const response = await fetch(downloadLink, {
          method: 'GET',
          headers: {
            'x-goog-api-key': process.env.GEMINI_API_KEY || '',
          },
        });
        
        if (!response.ok) throw new Error('Failed to download video');
        
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        setVideoUrl(url);
      } else {
        throw new Error('No video generated');
      }
    } catch (err: any) {
      console.error(err);
      if (err.message?.includes("Requested entity was not found")) {
        setHasKey(false);
        setError("API Key session expired or invalid. Please select your key again.");
      } else {
        setError(err.message || 'An unexpected error occurred during generation.');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  if (hasKey === false) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col items-center justify-center p-6 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-zinc-900/50 border border-zinc-800 p-8 rounded-3xl text-center space-y-6 backdrop-blur-xl"
        >
          <div className="w-16 h-16 bg-indigo-500/10 rounded-2xl flex items-center justify-center mx-auto">
            <Key className="w-8 h-8 text-indigo-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">API Key Required</h1>
            <p className="text-zinc-400 text-sm leading-relaxed">
              To use Veo 3 video generation, you must select a paid Google Cloud project API key.
            </p>
          </div>
          <button
            onClick={handleOpenKeySelector}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 group"
          >
            Select API Key
            <Sparkles className="w-4 h-4 group-hover:rotate-12 transition-transform" />
          </button>
          <p className="text-[10px] text-zinc-500 uppercase tracking-widest">
            Requires billing enabled • <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" className="underline hover:text-zinc-300">Learn more</a>
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100 font-sans selection:bg-indigo-500/30">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-900/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-900/10 blur-[120px] rounded-full" />
      </div>

      <main className="relative max-w-5xl mx-auto px-6 py-12 lg:py-20">
        <header className="mb-12 space-y-4">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-2 text-indigo-400 font-mono text-xs uppercase tracking-[0.2em]"
          >
            <Video className="w-4 h-4" />
            <span>AI Motion Engine</span>
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-5xl lg:text-7xl font-light tracking-tighter"
          >
            Veo <span className="italic font-serif text-indigo-400">Animator</span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-zinc-400 max-w-xl text-lg font-light leading-relaxed"
          >
            Breathe life into static images. Upload a photo and let our advanced AI model generate cinematic motion.
          </motion.p>
        </header>

        <div className="grid lg:grid-cols-[1fr,380px] gap-8 items-start">
          <div className="space-y-8">
            {/* Upload Area */}
            <section>
              <div 
                {...getRootProps()} 
                className={cn(
                  "relative aspect-video rounded-3xl border-2 border-dashed transition-all duration-500 overflow-hidden group cursor-pointer",
                  isDragActive ? "border-indigo-500 bg-indigo-500/5" : "border-zinc-800 hover:border-zinc-700 bg-zinc-900/20",
                  image ? "border-solid" : ""
                )}
              >
                <input {...getInputProps()} />
                
                <AnimatePresence mode="wait">
                  {image ? (
                    <motion.div 
                      key="preview"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0"
                    >
                      <img 
                        src={image.preview} 
                        alt="Preview" 
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                        <div className="flex flex-col items-center gap-2">
                          <RefreshCw className="w-8 h-8 text-white" />
                          <span className="text-sm font-medium">Click to replace image</span>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 flex flex-col items-center justify-center p-12 text-center space-y-4"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-zinc-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Upload className="w-8 h-8 text-zinc-400" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-lg font-medium">Drop your image here</p>
                        <p className="text-zinc-500 text-sm">Supports PNG, JPG, WebP</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </section>

            {/* Prompt Input */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono uppercase tracking-widest text-zinc-500">Motion Prompt (Optional)</label>
                <span className="text-[10px] text-zinc-600 italic">Describe how it should move</span>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. A gentle breeze blowing through the hair, cinematic lighting, 4k..."
                className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/50 transition-all resize-none h-24 font-light"
              />
            </section>

            {/* Action Button */}
            <button
              onClick={generateVideo}
              disabled={!image || isGenerating}
              className={cn(
                "w-full py-5 rounded-2xl font-medium text-lg transition-all flex items-center justify-center gap-3 relative overflow-hidden group",
                !image || isGenerating 
                  ? "bg-zinc-800 text-zinc-500 cursor-not-allowed" 
                  : "bg-white text-black hover:bg-zinc-200 active:scale-[0.98]"
              )}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  <span>Animate Image</span>
                </>
              )}
              
              {isGenerating && (
                <motion.div 
                  className="absolute bottom-0 left-0 h-1 bg-indigo-500"
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 60, ease: "linear" }}
                />
              )}
            </button>

            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3 text-red-400 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                <p>{error}</p>
              </motion.div>
            )}
          </div>

          {/* Result Sidebar */}
          <aside className="space-y-6">
            <div className="bg-zinc-900/30 border border-zinc-800/50 rounded-3xl p-6 backdrop-blur-md min-h-[400px] flex flex-col">
              <h2 className="text-xs font-mono uppercase tracking-widest text-zinc-500 mb-6">Output</h2>
              
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6">
                <AnimatePresence mode="wait">
                  {isGenerating ? (
                    <motion.div 
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-6"
                    >
                      <div className="relative w-24 h-24 mx-auto">
                        <div className="absolute inset-0 border-4 border-indigo-500/20 rounded-full" />
                        <motion.div 
                          className="absolute inset-0 border-4 border-t-indigo-500 rounded-full"
                          animate={{ rotate: 360 }}
                          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                        />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Sparkles className="w-8 h-8 text-indigo-400 animate-pulse" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-indigo-400 font-medium animate-pulse">
                          {LOADING_MESSAGES[loadingMessageIndex]}
                        </p>
                        <p className="text-zinc-500 text-xs max-w-[200px] mx-auto">
                          Video generation typically takes 1-2 minutes. Please stay on this page.
                        </p>
                      </div>
                    </motion.div>
                  ) : videoUrl ? (
                    <motion.div 
                      key="video"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="w-full space-y-4"
                    >
                      <div className="rounded-2xl overflow-hidden border border-zinc-800 bg-black aspect-[16/9]">
                        <video 
                          src={videoUrl} 
                          controls 
                          autoPlay 
                          loop 
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <a 
                        href={videoUrl} 
                        download="veo-animation.mp4"
                        className="flex items-center justify-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors py-2"
                      >
                        <Upload className="w-4 h-4 rotate-180" />
                        Download Video
                      </a>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="placeholder"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-4 opacity-30"
                    >
                      <div className="w-20 h-20 bg-zinc-800 rounded-full flex items-center justify-center mx-auto">
                        <Video className="w-10 h-10" />
                      </div>
                      <p className="text-sm">Your generated video will appear here</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="bg-indigo-500/5 border border-indigo-500/10 rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-indigo-400">
                <Sparkles className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">Pro Tip</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                For best results, use high-resolution images with clear subjects. Describe the specific motion you want (e.g., "slow pan right", "waves crashing").
              </p>
            </div>
          </aside>
        </div>
      </main>

      <footer className="max-w-5xl mx-auto px-6 py-12 border-t border-zinc-900 flex flex-col md:flex-row justify-between items-center gap-6 text-zinc-600 text-[10px] uppercase tracking-[0.2em]">
        <div className="flex items-center gap-4">
          <span>Powered by Veo 3</span>
          <span className="w-1 h-1 bg-zinc-800 rounded-full" />
          <span>Google AI Studio</span>
        </div>
        <div className="flex items-center gap-6">
          <button onClick={handleOpenKeySelector} className="hover:text-zinc-400 transition-colors">Change API Key</button>
          <a href="#" className="hover:text-zinc-400 transition-colors">Documentation</a>
        </div>
      </footer>
    </div>
  );
}
