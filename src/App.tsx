import { AnimatePresence, MotionConfig } from 'motion/react'
import { useState } from 'react'
import { StoreProvider, useStore } from './state/store'
import { Nav, type Tab } from './ui/Nav'
import { Welcome } from './screens/Welcome'
import { Home } from './screens/Home'
import { Log } from './screens/Log'
import { Progress } from './screens/Progress'
import { Rank } from './screens/Rank'
import { Settings } from './screens/Settings'

const BLOBS: Record<Tab, { top: string; left: string; size: number; o: number }> = {
  home: { top: '8%', left: '15%', size: 260, o: 0.5 },
  log: { top: '22%', left: '55%', size: 220, o: 0.42 },
  progress: { top: '26%', left: '20%', size: 260, o: 0.38 },
  rank: { top: '14%', left: '-10%', size: 240, o: 0.45 },
  settings: { top: '60%', left: '50%', size: 200, o: 0.25 },
}

function Shell() {
  const { data } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const b = BLOBS[data.profile ? tab : 'home']
  return (
    <div className="app">
      <div className="blob" style={{ top: b.top, left: b.left, width: b.size, height: b.size, opacity: b.o, transition: 'all .9s cubic-bezier(.16,1,.3,1)' }} />
      <div className="blob" style={{ bottom: '8%', right: '-20%', width: 180, height: 180, opacity: 0.22 }} />
      {!data.profile ? <Welcome /> : (
        <>
          <AnimatePresence mode="wait">
            {tab === 'home' && <Home key="home" go={setTab} />}
            {tab === 'log' && <Log key="log" />}
            {tab === 'progress' && <Progress key="progress" />}
            {tab === 'rank' && <Rank key="rank" />}
            {tab === 'settings' && <Settings key="settings" />}
          </AnimatePresence>
          <Nav tab={tab} onChange={setTab} />
        </>
      )}
    </div>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider fallback={<div className="app" />}>
        <Shell />
      </StoreProvider>
    </MotionConfig>
  )
}
