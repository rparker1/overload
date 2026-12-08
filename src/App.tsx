import { AnimatePresence, MotionConfig } from 'motion/react'
import { resumeSession } from './domain/timer'
import { useEffect, useRef, useState } from 'react'
import { LevelUp } from './ui/LevelUp'
import { WorkoutReview } from './screens/WorkoutReview'
import { PrBanner, XpFloats, type Banner, type Float } from './ui/Celebrations'
import { StoreProvider, useStore } from './state/store'
import { Nav, type Tab } from './ui/Nav'
import { Welcome } from './screens/Welcome'
import { Home } from './screens/Home'
import { Workout } from './screens/Workout'
import { WorkoutMode } from './screens/WorkoutMode'
import { elapsed } from './domain/schedule'
import { clock } from './screens/common'
import { IconPlayerPlayFilled } from '@tabler/icons-react'
import { motion } from 'motion/react'
import { Progress } from './screens/Progress'
import { Rank } from './screens/Rank'
import { Settings } from './screens/Settings'
import { Auth } from './screens/Auth'
import { WelcomeIntro } from './screens/WelcomeIntro'
import { AuthProvider, INTRO_SEEN, useAuth } from './state/auth'
import { usePublishStats } from './state/publish'

const BLOBS: Record<Tab, { top: string; left: string; size: number; o: number }> = {
  home: { top: '8%', left: '15%', size: 260, o: 0.5 },
  log: { top: '22%', left: '55%', size: 220, o: 0.42 },
  progress: { top: '26%', left: '20%', size: 260, o: 0.38 },
  rank: { top: '14%', left: '-10%', size: 240, o: 0.45 },
  settings: { top: '60%', left: '50%', size: 200, o: 0.25 },
}

function Shell() {
  const { data, derived, session, actions } = useStore()
  const { user, owner, wantSignIn, setOnApplied } = useAuth()
  const showAuth = !user && (!owner || wantSignIn)
  useEffect(() => setOnApplied(actions.reload), [actions, setOnApplied])
  usePublishStats()
  const [introSeen, setIntroSeen] = useState(() => localStorage.getItem(INTRO_SEEN) === '1')
  const [tab, setTab] = useState<Tab>('home')
  const [floats, setFloats] = useState<Float[]>([])
  const [banner, setBanner] = useState<Banner | null>(null)
  const [levelUp, setLevelUp] = useState<number | null>(null)
  const [review, setReview] = useState<string | null>(null)
  const prevLevel = useRef(derived.level.level)
  useEffect(() => {
    if (derived.level.level > prevLevel.current) setLevelUp(derived.level.level)
    prevLevel.current = derived.level.level
  }, [derived.level.level])

  const onXp = (xp: number, pr: string | null) => {
    const id = Date.now() + Math.random()
    setFloats((f) => [...f, { id, xp }])
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1300)
    if (pr) {
      setBanner({ id, title: pr, xp: 50 })
      setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), 2800)
    }
  }
  const b = BLOBS[data.profile ? tab : 'home']
  return (
    <div className={`app${session && session.runningSince == null ? ' has-resume' : ''}`}>
      <div className="blob" style={{ top: b.top, left: b.left, width: b.size, height: b.size, opacity: b.o, transition: 'all .9s cubic-bezier(.16,1,.3,1)' }} />
      <div className="blob" style={{ bottom: '8%', right: '-20%', width: 180, height: 180, opacity: 0.22 }} />
      {showAuth ? (!data.profile && !introSeen
        ? <WelcomeIntro onStart={() => { localStorage.setItem(INTRO_SEEN, '1'); setIntroSeen(true) }} />
        : <Auth hasData={!!data.profile || data.workouts.length > 0} />)
        : !data.profile ? <Welcome /> : session?.runningSince != null ? <WorkoutMode onXp={onXp} onFinish={setReview} /> : (
        <>
          <AnimatePresence mode="wait">
            {tab === 'home' && <Home key="home" go={setTab} />}
            {tab === 'log' && <Workout key="log" />}
            {tab === 'progress' && <Progress key="progress" />}
            {tab === 'rank' && <Rank key="rank" />}
            {tab === 'settings' && <Settings key="settings" />}
          </AnimatePresence>
          {session && (
            <motion.button type="button" className="resume-bar" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              onClick={() => actions.saveSession(resumeSession(session, Date.now()))}>
              <span className="row" style={{ gap: 8 }}><IconPlayerPlayFilled size={16} />Resume workout</span>
              <span className="num" style={{ fontWeight: 300 }}>{clock(elapsed(session, Date.now()))}</span>
            </motion.button>
          )}
          <Nav tab={tab} onChange={setTab} />
        </>
      )}
      {!showAuth && data.profile && ( // above workout mode too, so ticking a set still celebrates
        <>
          <XpFloats floats={floats} />
          <PrBanner banner={banner} />
          {review && <WorkoutReview date={review} onClose={() => setReview(null)} />}
          <AnimatePresence>{levelUp != null && <LevelUp key="lvl" level={levelUp} onDone={() => setLevelUp(null)} />}</AnimatePresence>
        </>
      )}
    </div>
  )
}

function Stored() {
  const { user, sync } = useAuth()
  // a fresh store per account, so nothing from the last person signed in lingers in memory
  return (
    <StoreProvider key={user?.id ?? 'signed-out'} fallback={<div className="app" />} onSaved={() => sync?.nudge()}>
      <Shell />
    </StoreProvider>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider fallback={<div className="app" />}>
        <Stored />
      </AuthProvider>
    </MotionConfig>
  )
}
