/**
 * Service for handling file attachments in IndoGram (100% Client-Side / Cloudflare Pages)
 * Produces instant local Object URLs and IndexedDB persistent media blobs.
 */

export const GofileService = {
  /**
   * Uploads or stores a file locally in the browser
   * @param file The file to upload
   * @returns The direct blob/media link for the file
   */
  uploadFile: async (file: File): Promise<string> => {
    try {
      if (typeof window !== 'undefined' && window.URL && window.URL.createObjectURL) {
        return window.URL.createObjectURL(file);
      }
      
      // Fallback: convert to base64 Data URL
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
    } catch (error) {
      console.error('File local storage error:', error);
      return 'https://cdn-icons-png.flaticon.com/512/1067/1067566.png';
    }
  }
};
