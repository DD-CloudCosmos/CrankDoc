'use client'

import { useState, useEffect, useRef } from 'react'
import { useSyncedDiagnosticJob } from '@/hooks/useSyncedDiagnosticJob'
import type { SyncedDiagnosticJob } from '@/lib/syncedGarage'
import { buildJobReport, jobKey, newJob, restoreJob, type GuideScope, type JobOutcome } from '@/lib/diagnosticJob'
import { Button } from '@/components/ui/button'
import { GroupedList, ListRow } from '@/components/ui/grouped-list'
import { SafetyBadge } from '@/components/SafetyBadge'
import { StepSkillNotice } from '@/components/SkillNotice'
import type { DecisionTreeData, DecisionTreeNode } from '@/types/database.types'
import { AlertTriangle, ChevronLeft, RotateCcw, ChevronRight, Wrench } from 'lucide-react'

interface TreeWalkerProps {
  treeData: DecisionTreeData
  treeTitle: string
  /** Hide the title when the page already shows it as its h1 */
  showTitle?: boolean
  guideId?: string
  guideScope?: GuideScope
  bikeId?: string
  bikeName?: string
  remoteJob?: SyncedDiagnosticJob
  expectedOwner?: string
}

/** Text of the option on `from` that leads to `toId`, used for the answers trail. */
function answerText(from: DecisionTreeNode | undefined, toId: string): string | null {
  if (!from) return null
  if (from.type === 'question') return from.options?.find((o) => o.next === toId)?.text ?? null
  // Check steps have a single "continue"; show what was checked
  return from.text
}

export function TreeWalker({ treeData, treeTitle, showTitle = true, guideId, guideScope = 'unknown', bikeId, bikeName, remoteJob, expectedOwner }: TreeWalkerProps) {
  const key = guideId && !remoteJob ? jobKey(guideId, bikeId) : null
  const [job, setJob] = useState(() => remoteJob?.job ?? newJob(treeData))
  const sync = useSyncedDiagnosticJob(remoteJob, expectedOwner, job)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [storageError, setStorageError] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [resumeWarning, setResumeWarning] = useState(false)
  const initialData = useRef(treeData)
  useEffect(() => {
    if (!key) return
    try {
      const raw = localStorage.getItem(key)
      const restored = restoreJob(raw, initialData.current)
      // Deliberately do not overwrite an incompatible saved guide version until a new case is explicitly started.
      if (restored) setJob(restored)
      else if (raw) setResumeWarning(true)
    } catch { setStorageError(true) }
    setLoadedKey(key)
  }, [key])
  useEffect(() => {
    if (!key || loadedKey !== key || resumeWarning) return
    let failed = false
    try { localStorage.setItem(key, JSON.stringify({ ...job, title: treeTitle, bikeName })); window.dispatchEvent(new Event('crankdoc:jobs-changed')) }
    catch { failed = true }
    // Notify after the storage operation without a synchronous effect state update.
    let mounted = true
    queueMicrotask(() => { if (mounted) setStorageError(failed) })
    return () => { mounted = false }
  }, [job, key, loadedKey, resumeWarning, treeTitle, bikeName])
  const history = job.history
  const findNode = (id: string) => treeData.nodes.find((n) => n.id === id)
  const currentNodeId = history[history.length - 1]
  const currentNode = findNode(currentNodeId)
  const stepNumber = history.length
  const stepRef = useRef<HTMLDivElement>(null)
  const priorStep = useRef(currentNodeId)
  useEffect(() => {
    if (priorStep.current !== currentNodeId && (!key || loadedKey === key)) {
      stepRef.current?.focus()
    }
    priorStep.current = currentNodeId
  }, [currentNodeId, key, loadedKey])

  function navigateTo(nodeId: string) {
    setJob(prev => ({ ...prev, history: [...prev.history, nodeId], outcome: 'unconfirmed', outcomeNote: '', updatedAt: new Date().toISOString() }))
  }
  function goBack() {
    setJob(prev => {
      if (prev.history.length < 2) return prev
      const history = prev.history.slice(0, -1)
      const observations = Object.fromEntries(Object.entries(prev.observations).filter(([id]) => history.includes(id)))
      return { ...prev, history, observations, outcome: 'unconfirmed', outcomeNote: '', updatedAt: new Date().toISOString() }
    })
  }
  function restart() {
    if (key && !confirmRestart && !resumeWarning) { setConfirmRestart(true); return }
    setJob(newJob(treeData)); setConfirmRestart(false); setResumeWarning(false)
  }
  function downloadText(text: string, name: string) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function attachPhoto(file: File | undefined) {
    if (!file) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) { setPhotoError('Choose a JPEG, PNG or WebP under 12 MB.'); return }
    setPhotoBusy(true); setPhotoError('')
    try {
      const image = await createImageBitmap(file)
      try {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 960 / Math.max(image.width, image.height))
        canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale))
        const context = canvas.getContext('2d')
        if (!context) throw new Error('No canvas')
        context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height)
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        let photo = canvas.toDataURL('image/jpeg', 0.72)
        if (photo.length > 450000) photo = canvas.toDataURL('image/jpeg', 0.45)
        if (photo.length > 450000 || !photo.startsWith('data:image/jpeg;base64,')) throw new Error('Photo too large')
        setJob(prev => ({ ...prev, photo, updatedAt: new Date().toISOString() }))
      } finally { image.close() }
    } catch { setPhotoError('Could not prepare this image. Try a smaller JPEG or PNG.') }
    finally { setPhotoBusy(false) }
  }
  function downloadPhoto() { if (job.photo) { const a=document.createElement('a');a.href=job.photo;a.download='crankdoc-job-photo.jpg';a.click() } }
  function exportReport() { downloadText(buildJobReport(job, treeData, treeTitle, guideScope, bikeName), 'crankdoc-diagnostic-job.txt') }
  function downloadOldJob() { if (key) { try { const raw=localStorage.getItem(key); if(raw) downloadText(raw,'crankdoc-prior-job.json') } catch {setStorageError(true)} } }
  if (key && loadedKey !== key) return <p role="status">Loading diagnostic job…</p>
  if (resumeWarning) return <div className="space-y-3 rounded-[14px] bg-caution-background p-4"><p>This guide has changed or the saved path is invalid. The old job is not being reused or overwritten automatically. Start a new job on the current guide to continue.</p><Button onClick={downloadOldJob} variant="outline">Download prior saved job</Button><Button onClick={restart}>Start a new job (replace old saved session)</Button></div>

  if (!currentNode) {
    return (
      <div className="rounded-[20px] bg-card p-8 text-center shadow-card">
        <p className="text-muted-foreground">Error: Could not find diagnostic step.</p>
        <Button disabled={Boolean(remoteJob)} onClick={restart} variant="secondary" className="mt-4">
          <RotateCcw />
          Start Over
        </Button>
      </div>
    )
  }

  const trail = history
    .slice(1)
    .map((id, index) => answerText(findNode(history[index]), id))
    .filter((text): text is string => Boolean(text))

  return (
    <div className="space-y-3">
      {/* Header */}
      <div ref={stepRef} tabIndex={-1} className="flex scroll-mt-16 items-start justify-between gap-3 focus:outline-none">
        <div>
          {showTitle && <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">{treeTitle}</h2>}
          <p className="mt-1 text-[15px] text-muted-foreground" aria-live="polite">
            Step {stepNumber}
          </p>
        </div>
        <SafetyBadge level={currentNode.safety} className="mt-1 shrink-0" />
      </div>

      <StepSkillNotice safety={currentNode.safety} />

      {/* Safety Warning */}
      {currentNode.warning && (
        <div role="note" className="flex items-start gap-3 rounded-[14px] bg-caution-background p-4">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-caution-foreground" />
          <p className="text-[15px] text-caution-foreground">{currentNode.warning}</p>
        </div>
      )}

      {/* Current step */}
      <section aria-labelledby="current-step" className="space-y-3">
        <h3 id="current-step" className="text-[24px] md:text-[28px] font-bold leading-tight tracking-[-0.022em]">
          {currentNode.text}
        </h3>

        {currentNode.type === 'question' && currentNode.options && (
          <GroupedList>
            {currentNode.options.map((option) => (
              <ListRow
                key={option.next}
                label={option.text}
                chevron
                onClick={() => navigateTo(option.next)}
              />
            ))}
          </GroupedList>
        )}

        {currentNode.type === 'check' && (
          <div className="space-y-4">
            {currentNode.instructions && (
              <p className="rounded-[20px] bg-card p-5 text-[17px] leading-relaxed text-foreground shadow-card">
                {currentNode.instructions}
              </p>
            )}
            {currentNode.next && (
              <Button onClick={() => navigateTo(currentNode.next!)} className="w-full rounded-[14px]">
                Continue
                <ChevronRight />
              </Button>
            )}
          </div>
        )}

        {currentNode.type === 'solution' && (
          <div className="space-y-4">
            {currentNode.action && (
              <div className="flex items-start gap-3 rounded-[20px] bg-card p-5 shadow-card">
                <Wrench aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <p className="text-[17px] font-semibold">{currentNode.action}</p>
              </div>
            )}
            {currentNode.details && (
              <p className="text-[17px] leading-relaxed text-muted-foreground">{currentNode.details}</p>
            )}
            <div className={`flex items-center gap-2 rounded-[14px] p-3.5 ${currentNode.safety === 'red' ? 'bg-danger-background text-danger-foreground' : 'bg-caution-background text-caution-foreground'}`}>
              <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className="text-[15px] font-medium">{currentNode.safety === 'red' ? 'Professional assessment recommended. Do not treat this as a confirmed repair.' : 'Possible cause or next step — not a confirmed repair.'}</span>
            </div>
          </div>
        )}
      </section>

      {/* Navigation */}
      <div className="flex flex-wrap gap-2">
        {history.length > 1 && (
          <Button variant="secondary" onClick={goBack}>
            <ChevronLeft />
            Back
          </Button>
        )}
        {!remoteJob && (currentNode.type === 'solution' || (key && history.length > 1)) && (
          <Button variant="ghost" onClick={restart}>
            <RotateCcw />
            Start Over
          </Button>
        )}
      </div>

      {remoteJob && <div role="status" className={`text-[13px] ${sync.status === 'conflict' || sync.status === 'error' ? 'rounded-xl bg-caution-background p-3 text-caution-foreground' : 'text-muted-foreground'}`}>
        {sync.status === 'synced' ? 'Synced to your private workspace' : sync.status === 'saving' || sync.status === 'unsaved' ? 'Saving changes…' : sync.status === 'conflict' ? 'This case changed on another device. Your changes are not synced.' : 'Changes not synced. ' + sync.error}
        {(sync.status === 'error' || sync.status === 'conflict') && <div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" onClick={exportReport}>Export current work</Button>{sync.status === 'error' ? <Button variant="outline" onClick={sync.retry}>Retry sync</Button> : <a className="inline-flex min-h-11 items-center text-link" href={'/garage/diagnose/'+encodeURIComponent(remoteJob.id)}>Reload saved version</a>}</div>}
      </div>}
      {confirmRestart && <div role="alert" className="space-y-2 rounded-[12px] bg-caution-background p-3"><p>This replaces your saved case. Export it first if you need the record.</p><Button variant="outline" onClick={()=>setConfirmRestart(false)}>Keep current job</Button><Button onClick={restart}>Replace and start new job</Button></div>}
      {storageError && <p role="status" className="rounded-[12px] bg-caution-background p-3 text-[14px] text-caution-foreground">Not saved — export before leaving.</p>}
      {(key || remoteJob) && <details key={currentNodeId} open={currentNode.type === 'solution' || undefined} className="rounded-[14px] bg-card px-4 shadow-card">
        <summary className="min-h-11 cursor-pointer py-3 text-[15px] font-semibold">Diagnostic job card <span className="ml-1 text-[13px] font-normal text-muted-foreground">Notes, photos & export</span></summary>
        <section aria-label="Diagnostic job card" className="space-y-3 pb-4">
        {key && !storageError && <p role="status" className="text-[13px] text-muted-foreground">Saved on this device</p>}
        <label className="block text-[15px]">Measurement or observation (including units)
          <textarea maxLength={2000} rows={2} className="mt-1 block w-full rounded-[12px] border border-separator bg-background p-2" value={job.observations[currentNodeId] ?? ''} onChange={event => {const value=event.target.value;setJob(prev => ({...prev, observations: {...prev.observations, [currentNodeId]: value}, updatedAt:new Date().toISOString()}))}} placeholder="e.g. observed reading, conditions, what you checked" />
        </label>
        {currentNode.type === 'solution' && <>
          <label className="block text-[15px]">Outcome (your own report, not a safety certification)
            <select className="mt-1 block w-full rounded-[12px] border border-separator bg-background p-2" value={job.outcome} onChange={event => {const outcome=event.target.value as JobOutcome;setJob(prev=>({...prev,outcome,updatedAt:new Date().toISOString()}))}}><option value="unconfirmed">Not confirmed</option><option value="needs-mechanic">Needs professional assessment</option><option value="resolved">I report the issue resolved</option></select>
          </label>
          <label className="block text-[15px]">What happened / follow-up<textarea className="mt-1 block w-full rounded-[12px] border border-separator bg-background p-2" rows={2} maxLength={2000} value={job.outcomeNote} onChange={event => {const outcomeNote=event.target.value;setJob(prev=>({...prev,outcomeNote,updatedAt:new Date().toISOString()}))}} /></label>
        </>}
        <div className="space-y-2">
          <label className="block text-[15px]">Attach a photo (optional{remoteJob ? ', private sync' : ', local only'})
            <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-[13px]" disabled={photoBusy} onChange={event=>{const file=event.target.files?.[0];event.target.value='';void attachPhoto(file)}} />
          </label>
          {photoBusy && <p role="status">Preparing photo…</p>}
          {photoError && <p role="alert" className="text-danger-foreground">{photoError}</p>}
          {job.photo && <div className="flex flex-wrap gap-2"><span className="text-[13px] text-muted-foreground">One photo attached to this job.</span><Button variant="outline" onClick={downloadPhoto}>Download photo</Button><Button variant="ghost" onClick={()=>setJob(prev=>({...prev,photo:undefined,updatedAt:new Date().toISOString()}))}>Remove photo</Button></div>}
        </div>
        <Button type="button" variant="outline" onClick={exportReport}>Export job report</Button>
      </section></details>}
      {/* Answers so far */}
      {trail.length > 0 && (
        <details key={stepNumber} className="text-[14px] text-muted-foreground"><summary className="min-h-11 cursor-pointer py-3 font-medium text-link">Your answers ({trail.length})</summary><GroupedList>
          {trail.map((text, index) => (
            <ListRow
              key={`${index}-${text}`}
              label={<span className="text-[15px]">{text}</span>}
              leading={<span aria-hidden="true" className="h-2 w-2 rounded-full bg-safe" />}
            />
          ))}
        </GroupedList></details>
      )}

      {/* Disclaimer */}
      <p className="text-[13px] text-muted-foreground">
        CrankDoc provides diagnostic guidance for educational reference only. Always follow manufacturer service manual procedures.
      </p>
    </div>
  )
}
