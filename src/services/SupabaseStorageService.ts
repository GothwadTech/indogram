/**
 * Service for handling media assets in IndoGram (100% Client-Side / Cloudflare Pages)
 */
export const SupabaseStorageService = {
  /**
   * Uploads a file to a local object URL
   * @param file The file object to upload
   * @returns The local object URL
   */
  uploadFile: async (
    file: File,
    bucket: string = 'chat-media',
    folder: string = 'general'
  ): Promise<string> => {
    try {
      if (typeof window !== 'undefined' && window.URL && window.URL.createObjectURL) {
        return window.URL.createObjectURL(file);
      }
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => resolve('https://cdn-icons-png.flaticon.com/512/1067/1067566.png');
        reader.readAsDataURL(file);
      });
    } catch {
      return 'https://cdn-icons-png.flaticon.com/512/1067/1067566.png';
    }
  },

  /**
   * Specifically for documents (PDF, APK, ZIP, etc.)
   */
  uploadDocument: async (file: File): Promise<string> => {
    return SupabaseStorageService.uploadFile(file, 'chat-media', 'documents');
  },

  /**
   * Specifically for images
   */
  uploadImage: async (file: File, onProgress?: (progress: number) => void, bucket: string = 'chat-media'): Promise<string> => {
    if (onProgress) onProgress(100);
    return SupabaseStorageService.uploadFile(file, bucket, 'images');
  },

  /**
   * Specifically for videos
   */
  uploadVideo: async (file: File, onProgress?: (progress: number) => void, bucket: string = 'chat-media'): Promise<string> => {
    if (onProgress) onProgress(100);
    return SupabaseStorageService.uploadFile(file, bucket, 'videos');
  },

  /**
   * Specifically for audio
   */
  uploadAudio: async (file: File | Blob, onProgress?: (progress: number) => void): Promise<string> => {
    const audioFile = file instanceof File ? file : new File([file], `audio_${Date.now()}.webm`, { type: file.type });
    if (onProgress) onProgress(100);
    return SupabaseStorageService.uploadFile(audioFile, 'chat-media', 'audio');
  },

  /**
   * Deletes a file from Storage
   */
  deleteFile: async (filePath: string, bucket: string = 'chat-media'): Promise<void> => {
    // No-op for client-side blobs
  }
};

export const getSupabase = () => null;
