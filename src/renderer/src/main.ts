import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import type { EditingWorkspaceApi } from '../../shared/workspace.ts'

declare global {
  interface Window {
    workspace: EditingWorkspaceApi
  }
}

createApp(App).mount('#app')
