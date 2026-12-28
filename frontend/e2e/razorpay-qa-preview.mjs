import { preview } from 'vite'
import { fileURLToPath } from 'node:url'

// Serve the built accounts UI on a separate loopback origin. Never reuse the original Vite proxy.
const server = await preview({
  root: fileURLToPath(new URL('..',import.meta.url)),
  configFile:false,
  envDir:false,
  preview:{
    host:'127.0.0.1',port:5199,strictPort:true,cors:false,
    proxy:{'/api':{target:'http://127.0.0.1:18145',ws:true,changeOrigin:true}}
  }
})
server.printUrls()
