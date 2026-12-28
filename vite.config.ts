import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// GitHub Pages では https://<user>.github.io/pia/ で配信されるため、本番ビルド時のみ base を /pia/ にする
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/pia/' : '/',
  plugins: [react()],
}))
