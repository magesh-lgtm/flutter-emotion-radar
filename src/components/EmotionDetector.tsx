
import React, { useState, useEffect } from 'react';
import CameraView from './CameraView';
import EmotionDisplay from './EmotionDisplay';
import PermissionRequest from './PermissionRequest';
import { EmotionResult } from '@/utils/faceApiUtils';
import { loadFaceApiModels, detectFaceEmotions, mapFaceApiEmotionToAppEmotion } from '@/utils/faceApiUtils';
import { useToast } from "@/hooks/use-toast";

const EmotionDetector: React.FC = () => {
  const [permissionState, setPermissionState] = useState<'prompt' | 'denied' | 'granted' | 'error'>('prompt');
  const [detectedEmotion, setDetectedEmotion] = useState<EmotionResult | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [mode, setMode] = useState<'camera' | 'upload'>('camera');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const { toast } = useToast();
  
  // Load Face-API.js models when component mounts
  useEffect(() => {
    const loadModels = async () => {
      if (!modelsLoaded && !isLoadingModels) {
        setIsLoadingModels(true);
        try {
          await loadFaceApiModels();
          setModelsLoaded(true);
          toast({
            title: "Models Loaded",
            description: "Facial recognition models loaded successfully.",
          });
        } catch (error) {
          console.error("Failed to load models:", error);
          toast({
            title: "Model Loading Error",
            description: "Could not load facial recognition models. Please refresh and try again.",
            variant: "destructive"
          });
        } finally {
          setIsLoadingModels(false);
        }
      }
    };
    
    loadModels();
  }, []);
  
  // Function to handle camera permission request
  const requestCameraPermission = async () => {
    try {
      const result = await navigator.mediaDevices.getUserMedia({ video: true });
      
      // If we get here, permission was granted
      setPermissionState('granted');
      
      // Clean up the stream since we don't need it yet
      result.getTracks().forEach(track => track.stop());
    } catch (error) {
      // Check if the error is a permission denied error
      if ((error as Error).name === 'NotAllowedError' || 
          (error as Error).name === 'PermissionDeniedError') {
        setPermissionState('denied');
        toast({
          title: "Permission Denied",
          description: "You need to allow camera access to use this feature.",
          variant: "destructive"
        });
      } else {
        console.error("Error accessing camera:", error);
        setPermissionState('error');
        toast({
          title: "Camera Error",
          description: "There was a problem accessing your camera.",
          variant: "destructive"
        });
      }
    }
  };
  
  // Process video frames to detect emotions using Face-API.js
  const handleVideoFrame = async (imageData: ImageData, videoElement: HTMLVideoElement) => {
    if (!modelsLoaded) {
      // Don't attempt detection until models are loaded
      setDetectedEmotion({
        emotion: 'neutral',
        confidence: 0,
        faceDetected: false,
      });
      return;
    }
    
    try {
      // Use the video element directly for face detection
      const detections = await detectFaceEmotions(videoElement);
      
      if (detections) {
        // We have a face with expressions
        const { emotion, confidence } = mapFaceApiEmotionToAppEmotion(detections.expressions);
        
        setDetectedEmotion({
          emotion,
          confidence,
          faceDetected: true
        });
      } else {
        // No face detected
        setDetectedEmotion({
          emotion: 'no-face',
          confidence: 0,
          faceDetected: false
        });
      }
    } catch (error) {
      console.error("Error analyzing frame:", error);
      // Keep the last detected emotion or set to neutral if none exists
      if (!detectedEmotion) {
        setDetectedEmotion({
          emotion: 'neutral',
          confidence: 0,
          faceDetected: false
        });
      }
    }
  };
  
  // Check initially if we already have camera permission
  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      // Try to check permission status
      navigator.permissions?.query({ name: 'camera' as PermissionName })
        .then(permissionStatus => {
          if (permissionStatus.state === 'granted') {
            setPermissionState('granted');
          } else if (permissionStatus.state === 'denied') {
            setPermissionState('denied');
          } else {
            setPermissionState('prompt');
          }
          
          permissionStatus.onchange = () => {
            setPermissionState(permissionStatus.state as 'prompt' | 'denied' | 'granted');
          };
        })
        .catch(() => {
          // If we can't query permission status, we'll have to try to access the camera
          // This will be handled when the user clicks the permission button
        });
    } else {
      setPermissionState('error');
      toast({
        title: "Camera Not Supported",
        description: "Your browser or device does not support camera access.",
        variant: "destructive"
      });
    }
  }, []);
  
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!modelsLoaded) {
      toast({
        title: "Models Loading",
        description: "Please wait for models to load before uploading.",
        variant: "destructive"
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const imageUrl = event.target?.result as string;
      setUploadedImage(imageUrl);

      const img = new Image();
      img.onload = async () => {
        try {
          const detections = await detectFaceEmotions(img);
          
          if (detections) {
            const { emotion, confidence } = mapFaceApiEmotionToAppEmotion(detections.expressions);
            setDetectedEmotion({
              emotion,
              confidence,
              faceDetected: true
            });
          } else {
            setDetectedEmotion({
              emotion: 'no-face',
              confidence: 0,
              faceDetected: false
            });
            toast({
              title: "No Face Detected",
              description: "Could not detect a face in the uploaded image.",
              variant: "destructive"
            });
          }
        } catch (error) {
          console.error("Error analyzing image:", error);
          toast({
            title: "Analysis Error",
            description: "Failed to analyze the image.",
            variant: "destructive"
          });
        }
      };
      img.src = imageUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col items-center w-full gap-4">
      {!modelsLoaded && (
        <div className="w-full max-w-md p-4 bg-blue-50 rounded-lg text-center mb-2">
          <p className="font-medium text-blue-700">Loading facial recognition models...</p>
          <div className="mt-2 h-1 bg-blue-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full animate-pulse"></div>
          </div>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setMode('camera')}
          className={`px-6 py-2 rounded-md font-medium transition-colors ${
            mode === 'camera'
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
          }`}
        >
          Camera
        </button>
        <button
          onClick={() => setMode('upload')}
          className={`px-6 py-2 rounded-md font-medium transition-colors ${
            mode === 'upload'
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
          }`}
        >
          Upload Image
        </button>
      </div>
      
      {mode === 'camera' ? (
        <>
          {permissionState !== 'granted' ? (
            <PermissionRequest 
              onRequestPermission={requestCameraPermission} 
              permissionState={permissionState}
            />
          ) : (
            <div className="w-full max-w-md">
              <CameraView 
                onFrame={handleVideoFrame} 
                hasPermission={permissionState === 'granted'} 
              />
              
              <div className="mt-4 px-2">
                <EmotionDisplay detectedEmotion={detectedEmotion} />
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="w-full max-w-md">
          <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
              id="image-upload"
            />
            <label
              htmlFor="image-upload"
              className="cursor-pointer flex flex-col items-center gap-2"
            >
              <svg className="w-12 h-12 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <span className="text-sm font-medium text-foreground">Click to upload an image</span>
              <span className="text-xs text-muted-foreground">PNG, JPG up to 10MB</span>
            </label>
          </div>

          {uploadedImage && (
            <div className="mt-4">
              <img src={uploadedImage} alt="Uploaded" className="w-full rounded-lg" />
              <div className="mt-4">
                <EmotionDisplay detectedEmotion={detectedEmotion} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EmotionDetector;
