import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';
export default defineConfig({
 plugins:[tailwind()],
 build:{
  outDir:'build',
  rollupOptions:{output:{manualChunks(id){
    if(id.includes('/node_modules/')){
      if(id.includes('/@supabase/'))return 'supabase';
      if(id.includes('/framer-motion/')||id.includes('/motion-'))return 'motion';
      if(id.includes('/node_modules/zod/'))return 'validation';
    }
  }}}
 }
});
