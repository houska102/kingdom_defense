import { createApp } from 'vue'
import './styles/main.scss'
import App from './App.vue'
import { initStore } from './game/store'

initStore()
createApp(App).mount('#app')
