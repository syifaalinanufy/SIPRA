import { useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'


function App() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100">
      <div className="rounded-xl bg-white p-8 shadow-lg">
        <h1 className="text-3xl font-bold text-blue-700">
          SIPRA
        </h1>
        <p className="mt-2 text-gray-600">
          Sistem Informasi Peminjaman Ruangan dan Aset
        </p>
        <button className="mt-5 rounded-lg bg-blue-600 px-5 py-2 text-white hover:bg-blue-700">
          Mulai
        </button>
      </div>
    </div>
  )
}

export default App