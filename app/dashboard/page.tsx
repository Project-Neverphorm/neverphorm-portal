// app/dashboard/page.tsx

'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import type { User } from '@supabase/supabase-js'
import { getLevelInfo, getStudioLevelInfo } from '@/lib/levels'
import Footer from '@/components/Footer'
import Link from 'next/link'
import { UPDATES } from '@/lib/updates'

type Task = {
  id: string
  name: string
  xp: number
  assigned_to_id: string
  status: 'active' | 'completed' | 'deleted'
  archived_at: string | null
  description: string | null
}

type XPEntry = {
  id: string
  task_name: string
  xp: number
  assigned_to_id: string
}

type TeamMember = {
  id: string
  full_name: string
  title: string
}

const XP_TIERS = [
  { value: 25, label: '25 XP — Light (quick, small)' },
  { value: 30, label: '30 XP — Light-Medium' },
  { value: 35, label: '35 XP — Medium' },
  { value: 40, label: '40 XP — Medium-Heavy' },
  { value: 45, label: '45 XP — Heavy (big, time-consuming)' },
]

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const [myProfile, setMyProfile] = useState<TeamMember | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [archivedTasks, setArchivedTasks] = useState<Task[]>([])
  const [xpLog, setXpLog] = useState<XPEntry[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [viewingMember, setViewingMember] = useState<TeamMember | null>(null)

  const [showLogTask, setShowLogTask] = useState(false)
  const [showArchive, setShowArchive] = useState(false)
  const [showStudioLevels, setShowStudioLevels] = useState(false)
  const [showLpocInfo, setShowLpocInfo] = useState(false)
  const [isManager, setIsManager] = useState(false)
  const [description, setDescription] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editXP, setEditXP] = useState(XP_TIERS[0].value)
  const [editDescription, setEditDescription] = useState('')

  const [newTaskName, setNewTaskName] = useState('')
  const [newTaskMemberId, setNewTaskMemberId] = useState('')
  const [newTaskXP, setNewTaskXP] = useState(XP_TIERS[0].value)

  const RESPONSIBILITIES: Record<string, string[]> = {
    'Studio Head & Creative Director': [
      'Creative direction across all titles',
      'Gameplay programming & technical architecture',
      'Business development & legal (DUNS, developer accounts, LLC)',
      '3D modeling, texturing and asset creation',
      'Studio operations & infrastructure',
      'Finance & accounting',
      'Hiring, recruiting, team building',
      'Marketing & community strategy',
      'Voice acting & audio direction',
      'Website & internal tools development',
    ],
    'Business Operations Lead': [
      'HR — onboarding, contracts, and team admin',
      'Publisher relations & outreach',
      'Marketing & launch coordination (release timing, store pages, PR pushes)',
      'Accounting & bookkeeping',
      'Legal & business affairs support',
    ],
    'Marketing & Community Lead': [
      'Social media & community strategy',
      'Marketing & launch coordination (release timing, store pages, PR pushes)',
      'Content calendar & promotional campaigns',
      'Press outreach & partnerships',
    ],
    'Level Designer': [
      'Level layout & greyboxing in the game engine',
      'Platform, hazard & trap placement',
      'Difficulty pacing & progression across levels',
      'Set dressing levels with environment assets',
      'Playtesting & iterating on level flow',
    ],
    'UI/UX Designer': [
      '2D UI/UX design across all titles',
      'Menu, HUD, and interface layout design',
      'Icon design & visual asset creation',
      'UI style guides & consistency across the catalog',
    ],
  }

    const loadTeam = async () => {
    const { data } = await supabase.from('profiles').select('id, full_name, title')
    const ORDER = [
      'Studio Head & Creative Director',
      'Business Operations Lead',
      'Marketing & Community Lead',
      'Level Designer',
      'UI/UX Designer',
    ]
    const sorted = (data ?? []).sort(
      (a, b) => ORDER.indexOf(a.title) - ORDER.indexOf(b.title)
    )
    setTeamMembers(sorted)
    if (sorted.length > 0) setNewTaskMemberId((prev) => prev || sorted[0].id)
  }

  const loadTasks = async () => {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Failed to load tasks:', error)
    } else if (data) {
      setTasks(data.filter((t) => t.status === 'active'))
      setArchivedTasks(
        data
          .filter((t) => t.status !== 'active')
          .sort((a, b) => new Date(b.archived_at ?? 0).getTime() - new Date(a.archived_at ?? 0).getTime())
      )
    }

    const { data: xpData, error: xpError } = await supabase.from('xp_log').select('*')
    if (xpError) {
      console.error('Failed to load XP log:', xpError)
    } else if (xpData) {
      setXpLog(xpData)
    }

    setTasksLoading(false)
  }

  useEffect(() => {
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }
      setUser(user)

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, full_name, title, role')
        .eq('id', user.id)
        .single()
      setMyProfile(profile)
      setIsManager(profile?.role === 'manager')

      setLoading(false)
    }
    checkUser()
    loadTeam()
    loadTasks()
  }, [router])

  const xpForMember = (memberId: string) =>
    xpLog.filter((e) => e.assigned_to_id === memberId).reduce((sum, e) => sum + e.xp, 0)

  const completedCountForMember = (memberId: string) =>
    archivedTasks.filter((t) => t.assigned_to_id === memberId && t.status === 'completed').length

  const completeTask = async (id: string) => {
    const task = tasks.find((t) => t.id === id)
    if (!task) return

    const { error: updateError } = await supabase
      .from('tasks')
      .update({ status: 'completed', archived_at: new Date().toISOString() })
      .eq('id', id)

    if (updateError) {
      alert(`Failed to complete task: ${updateError.message}`)
      return
    }

    const { error: xpError } = await supabase.from('xp_log').insert({
      task_name: task.name,
      xp: task.xp,
      assigned_to_id: task.assigned_to_id,
    })

    if (xpError) {
      alert(`Task completed, but XP failed to log: ${xpError.message}`)
    }

    loadTasks()
  }

  const deleteTask = async (id: string) => {
    const { error } = await supabase
      .from('tasks')
      .update({ status: 'deleted', archived_at: new Date().toISOString() })
      .eq('id', id)

    if (error) {
      console.error('Failed to delete task:', error)
      return
    }
    loadTasks()
  }

    const restoreTask = async (id: string, name: string) => {
    const task = archivedTasks.find((t) => t.id === id)
    if (!task) return

    const wasCompleted = task.status === 'completed'
    const message = wasCompleted
      ? `Restore "${name}" to current tasks? This removes the ${task.xp} XP it awarded.`
      : `Restore "${name}" to current tasks?`

    if (!window.confirm(message)) return

    setRestoringId(id)

    const { error: updateError } = await supabase
      .from('tasks')
      .update({ status: 'active', archived_at: null })
      .eq('id', id)

    if (updateError) {
      setRestoringId(null)
      alert(`Failed to restore task: ${updateError.message}`)
      return
    }

    if (wasCompleted) {
      const { error: xpError } = await supabase.from('xp_log').insert({
        task_name: `${task.name} (restored)`,
        xp: -task.xp,
        assigned_to_id: task.assigned_to_id,
      })

      if (xpError) {
        alert(`Task restored, but XP rollback failed: ${xpError.message}`)
      }
    }

    setRestoringId(null)
    loadTasks()
  }

  const startEdit = (task: Task) => {
    setEditingTaskId(task.id)
    setEditName(task.name)
    setEditXP(task.xp)
    setEditDescription(task.description ?? '')
  }

  const cancelEdit = () => {
    setEditingTaskId(null)
    setEditName('')
    setEditXP(XP_TIERS[0].value)
    setEditDescription('')
  }

  const saveTaskEdit = async () => {
    if (!editingTaskId || !editName.trim()) return

    const { error } = await supabase
      .from('tasks')
      .update({
        name: editName.trim(),
        xp: editXP,
        description: editDescription.trim() || null,
      })
      .eq('id', editingTaskId)

    if (error) {
      alert(`Failed to save task: ${error.message}`)
      return
    }

    cancelEdit()
    loadTasks()
  }

  const removeTaskFromModal = async (id: string, name: string) => {
    if (!window.confirm(`Remove "${name}"? It'll move to the archive as deleted.`)) return
    await deleteTask(id)
  }

  const closeMemberModal = () => {
    cancelEdit()
    setViewingMember(null)
  }

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTaskName.trim() || !newTaskMemberId) return

    const { error } = await supabase.from('tasks').insert({
      name: newTaskName.trim(),
      xp: newTaskXP,
      assigned_to_id: newTaskMemberId,
      created_by: user?.id,
      description: newTaskDescription.trim() || null,
    })

    if (error) {
      console.error('Failed to add task:', error)
      alert(`Failed to add task: ${error.message}`)
      return
    }
    setNewTaskDescription('')
    setNewTaskName('')
    setNewTaskXP(XP_TIERS[0].value)
    setShowLogTask(false)
    loadTasks()
  }

  const emptyArchive = async () => {
    if (archivedTasks.length === 0) return
    const confirmed = window.confirm(
      `Permanently clear ${archivedTasks.length} archived task${archivedTasks.length === 1 ? '' : 's'}? Your XP total is safe and won't be affected — this only clears the task history list.`
    )
    if (!confirmed) return

    const { error } = await supabase
      .from('tasks')
      .delete()
      .in('status', ['completed', 'deleted'])

    if (error) {
      console.error('Failed to empty archive:', error)
      return
    }
    loadTasks()
  }

  if (loading || tasksLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-foreground">Loading...</p>
      </div>
    )
  }

  const myTasks = tasks.filter((t) => t.assigned_to_id === user?.id)
  const myXP = xpForMember(user?.id ?? '')
  const myLevel = getLevelInfo(myXP)
  const myCompletedCount = completedCountForMember(user?.id ?? '')
  const studioXP = xpLog.reduce((sum, entry) => sum + entry.xp, 0)
  const studioLevel = getStudioLevelInfo(studioXP)

  const renderTeamList = () => (
    <div className="space-y-6">
      {teamMembers.map((member) => {
        const memberXP = xpForMember(member.id)
        const memberLevel = getLevelInfo(memberXP)
        const initials = member.full_name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2)

        return (
          <div key={member.id}>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-full bg-brand text-black font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{member.full_name}</p>
                <p className="text-xs text-text-secondary truncate">{member.title}</p>
              </div>
            </div>
            <p className="text-xs text-text-secondary mb-1">Lvl {memberLevel.level} · {memberLevel.progress} / {memberLevel.needed} XP</p>
            <div className="w-full h-1.5 bg-elevated rounded-full overflow-hidden">
              <div className="h-full bg-brand" style={{ width: `${Math.min(memberLevel.percent, 100)}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-clip">
      <Navbar />

      <div className="flex flex-1 min-w-0">

        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-72 shrink-0 border-r border-border-default px-6 py-10">
          <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-6">Team</h2>
          {renderTeamList()}
        </aside>

        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">

          <div className="mb-8 lg:mb-10">
            <h1 className="text-2xl font-bold break-words">Welcome back, {myProfile?.full_name ?? 'there'}</h1>
            <p className="text-text-secondary text-sm mt-1">Here&apos;s where things stand.</p>
          </div>

          {/* Mobile team section */}
          <details className="lg:hidden mb-8 border border-border-default rounded-lg group/team">
            <summary className="flex items-center justify-between px-4 py-3 cursor-pointer list-none text-sm uppercase tracking-wide text-text-secondary [&::-webkit-details-marker]:hidden">
              <span>Team ({teamMembers.length})</span>
              <span className="inline-block transition-transform group-open/team:rotate-180">▾</span>
            </summary>
            <div className="px-4 pb-4 pt-1">{renderTeamList()}</div>
          </details>

          <div className="border-b border-border-default pb-8 mb-8 lg:pb-10 lg:mb-10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm uppercase tracking-wide text-text-secondary">Studio Progress</h2>
              <button
                onClick={() => setShowStudioLevels(true)}
                className="text-xs text-brand hover:underline">About Studio Levels</button>
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-1 mb-4">
              <span className="text-5xl sm:text-6xl font-bold text-brand">Lvl {studioLevel.level}</span>
              <span className="text-green-300 text-sm pb-2">Starting Fresh!</span>
            </div>
            <div className="w-full h-2 bg-elevated rounded-full overflow-hidden">
              <div className="h-full bg-brand" style={{ width: `${Math.min(studioLevel.percent, 100)}%` }} />
            </div>
            <p className="text-sm text-text-secondary mt-2">{studioLevel.progress} / {studioLevel.needed} XP</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-10 border-b border-border-default pb-8 mb-8 lg:pb-10 lg:mb-10">
            <div>
              <p className="text-xs uppercase tracking-wide text-text-secondary mb-2">Next Goal</p>
              <p className="font-semibold">Complete Current Task Boxes</p>
              <p className="text-sm text-text-secondary mt-1">{studioLevel.needed - studioLevel.progress} XP to next level</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-text-secondary mb-2">Level Up Reward</p>
              <p className="font-semibold">Studio Level 1</p>
              <p className="text-sm text-brand mt-1">✓ Custom Studio Mug</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-text-secondary mb-2">Next Unlock</p>
              <p className="font-semibold">Reward Slot</p>
              <p className="text-sm text-text-secondary mt-1">Unlock after Level 1</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-10 xl:gap-12">

            <div className="lg:col-span-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h2 className="text-sm uppercase tracking-wide text-text-secondary">My Current Tasks</h2>
                <span className="text-xs text-text-secondary">🎯 Target: Ongoing</span>
              </div>
              <p className="text-2xl font-bold mb-1">Current Tasks</p>
              <p className="text-brand text-sm mb-3 break-words">Assigned to {myProfile?.full_name}</p>

              <div className="w-full h-2 bg-elevated rounded-full overflow-hidden mb-2">
                <div className="h-full bg-brand" style={{ width: `${Math.min(myLevel.percent, 100)}%` }} />
              </div>
              <p className="text-sm text-text-secondary mb-6">Lvl {myLevel.level} · {myLevel.progress} / {myLevel.needed} XP · {myCompletedCount} tasks completed</p>

              <div className="divide-y divide-neutral-800 lg:max-h-80 lg:overflow-y-auto lg:pr-2">
                {myTasks.length === 0 && (
                  <p className="text-sm text-text-secondary py-4">No active tasks. Log one from the admin panel.</p>
                )}
                {myTasks.map((task) => (
                  <div key={task.id} className="py-3 group">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          onClick={() => completeTask(task.id)}
                          aria-label={`Mark "${task.name}" complete`}
                          className="mt-0.5 w-6 h-6 lg:w-5 lg:h-5 rounded border border-neutral-600 hover:border-brand flex items-center justify-center shrink-0 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTaskId(expandedTaskId === task.id ? null : task.id)
                          }
                          className="text-sm text-left break-words min-w-0 hover:text-brand transition-colors"
                        >
                          {task.name}
                          {task.description && (
                            <span className="ml-2 text-xs text-text-secondary">
                              {expandedTaskId === task.id ? '▴' : '▾'}
                            </span>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-brand whitespace-nowrap">+{task.xp} XP</span>
                        <button
                          onClick={() => deleteTask(task.id)}
                          aria-label={`Delete "${task.name}"`}
                          className="p-1 text-neutral-600 hover:text-red-500 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {expandedTaskId === task.id && task.description && (
                      <p className="text-sm text-text-secondary mt-2 pl-9 lg:pl-8 whitespace-pre-wrap break-words">
                        {task.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-6 border-l-2 border-brand bg-elevated/40 rounded-r px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-brand mb-1">Before you check it off</p>
                <p className="text-sm text-neutral-300">
                  Only check off a task once it&apos;s actually done. Checking tasks off is how everyone stays up to date visually with where the studio is at, so please keep it accurate. Thank you and good day!
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-3">Responsibilities</h2>
              <div className="space-y-2">
                {(RESPONSIBILITIES[myProfile?.title ?? ''] ?? []).map((item) => (
                  <p key={item} className="text-sm text-neutral-300 flex items-start gap-2">
                    <span className="text-brand mt-1">•</span>
                    {item}
                  </p>
                ))}
              </div>

              {UPDATES.length > 0 && (() => {
                const latest = UPDATES[0]
                const postedAt = new Date(`${latest.date}T00:00:00`)
                const isNew = Date.now() - postedAt.getTime() < 7 * 24 * 60 * 60 * 1000

                return (
                  <div className="mt-10 border border-border-default rounded-lg p-5 bg-elevated/40">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm uppercase tracking-wide text-text-secondary">What&apos;s New</h2>
                      {isNew && (
                        <span className="text-[10px] font-bold uppercase tracking-wide bg-brand text-black rounded px-1.5 py-0.5">
                          New
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-secondary mb-1">
                      {postedAt.toLocaleDateString('en-US', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                    <p className="font-semibold mb-2">{latest.title}</p>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-text-secondary mb-4">
                      {latest.changes.map((change) => (
                        <li key={change}>{change}</li>
                      ))}
                    </ul>
                    <Link href="/dashboard/updates" className="text-sm text-brand hover:underline">
                      See all updates →
                    </Link>
                  </div>
                )
              })()}
            </div>

            {isManager && (
              <div className="min-w-0">
                <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-3">Admin</h2>
                <div className="flex flex-col gap-2 mb-8">
                  <button
                    onClick={() => setShowLogTask(true)}
                    className="text-sm text-left border border-neutral-700 hover:border-brand rounded px-4 py-3 lg:py-2 transition-colors"
                  >
                    + Log Task
                  </button>
                  <button
                    onClick={() => setShowArchive(true)}
                    className="text-sm text-left border border-neutral-700 hover:border-brand rounded px-4 py-3 lg:py-2 transition-colors flex items-center justify-between"
                  >
                    <span>Archived Tasks</span>
                    <span className="text-text-secondary">{archivedTasks.length}</span>
                  </button>
                </div>

                <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-3">Team Task Boxes</h2>
                {teamMembers
                  .filter((member) => member.id !== user?.id)
                  .map((member) => {
                    const memberXP = xpForMember(member.id)
                    const memberCompleted = completedCountForMember(member.id)
                    const memberLevel = getLevelInfo(memberXP)

                    return (
                      <button
                        key={member.id}
                        onClick={() => setViewingMember(member)}
                        className="w-full text-left border-l-2 border-brand pl-4 mb-6 py-1 rounded-r hover:bg-elevated/40 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold truncate">{member.full_name}</p>
                          <span className="text-sm text-text-secondary shrink-0">{memberLevel.progress}/{memberLevel.needed}</span>
                        </div>
                        <p className="text-brand text-sm">Current Tasks</p>
                        <p className="text-xs text-text-secondary mb-2">🎯 Target: Ongoing</p>
                        <div className="w-full h-2 bg-elevated rounded-full overflow-hidden mb-1">
                          <div className="h-full bg-brand" style={{ width: `${Math.min(memberLevel.percent, 100)}%` }} />
                        </div>
                        <p className="text-xs text-text-secondary">{memberCompleted} tasks complete</p>
                      </button>
                    )
                  })}
                {teamMembers.filter((m) => m.id !== user?.id).length === 0 && (
                  <p className="text-xs text-text-secondary">No other team members yet.</p>
                )}
              </div>
            )}

          </div>

        </main>
      </div>

      <Footer />

      {showLogTask && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4">
          <div className="w-full max-w-sm bg-elevated border border-border-default rounded-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold">Log a new task</h3>
              <button onClick={() => setShowLogTask(false)} aria-label="Close" className="text-text-secondary hover:text-foreground">✕</button>
            </div>

            <form onSubmit={addTask} className="space-y-4">
              <div>
                <label className="block text-xs text-text-secondary mb-1.5">Task name</label>
                <input
                  type="text"
                  value={newTaskName}
                  onChange={(e) => setNewTaskName(e.target.value)}
                  placeholder="e.g. Update store listing screenshots"
                  required
                  className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-xs text-text-secondary mb-1.5">
                  Description <span className="opacity-60">(optional)</span>
                </label>
                <textarea
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  placeholder="Details, steps, links, anything they need to know"
                  rows={4}
                  className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand resize-y"
                />
              </div>

              <div>
                <label className="block text-xs text-text-secondary mb-1.5">Assign to</label>
                <select
                  value={newTaskMemberId}
                  onChange={(e) => setNewTaskMemberId(e.target.value)}
                  className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand"
                >
                  {teamMembers.map((member) => (
                    <option key={member.id} value={member.id}>{member.full_name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-text-secondary mb-1.5">XP value</label>
                <select
                  value={newTaskXP}
                  onChange={(e) => setNewTaskXP(Number(e.target.value))}
                  className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand"
                >
                  {XP_TIERS.map((tier) => (
                    <option key={tier.value} value={tier.value}>{tier.label}</option>
                  ))}
                </select>
              </div>

              <button type="submit" className="w-full bg-brand text-black font-semibold rounded py-2 text-sm mt-2">
                Add task
              </button>
            </form>
          </div>
        </div>
      )}

      {showArchive && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4">
          <div className="w-full max-w-md bg-elevated border border-border-default rounded-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold">Archived tasks</h3>
              <button onClick={() => setShowArchive(false)} aria-label="Close" className="text-text-secondary hover:text-foreground">
                ✕
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-neutral-800 mb-4">
              {archivedTasks.length === 0 && (
                <p className="text-sm text-text-secondary py-4">Nothing archived yet.</p>
              )}
              {archivedTasks.map((task) => {
                const member = teamMembers.find((m) => m.id === task.assigned_to_id)
                return (
                  <div key={task.id} className="py-3">
                    <div className="flex items-center justify-between">
                      <p className={`text-sm ${task.status === 'completed' ? 'line-through text-text-muted' : ''}`}>
                        {task.name}
                      </p>
                      <span className="text-sm text-neutral-600">+{task.xp} XP</span>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-xs text-text-secondary">
                        {member?.full_name ?? 'Unknown'} · {task.archived_at ? new Date(task.archived_at).toLocaleDateString() : ''}
                        {task.status === 'deleted' && <span className="text-red-400 ml-1">(was deleted)</span>}
                      </p>
                      {isManager && (
                        <button
                          onClick={() => restoreTask(task.id, task.name)}
                          disabled={restoringId === task.id}
                          className="text-xs text-sky-400 hover:text-sky-300 disabled:opacity-50"
                        >
                          {restoringId === task.id ? 'Restoring...' : 'Restore'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {archivedTasks.length > 0 && (
              <button
                onClick={emptyArchive}
                className="w-full border border-red-500/40 text-red-500 hover:bg-red-500/10 rounded py-2 text-sm transition-colors"
              >
                Empty archive
              </button>
            )}
          </div>
        </div>
      )}

      {viewingMember && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4"
          onClick={closeMemberModal}
        >
          <div
            className="w-full max-w-md bg-elevated border border-border-default rounded-lg p-6 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-semibold">{viewingMember.full_name}</h3>
                <p className="text-xs text-text-secondary">{viewingMember.title}</p>
              </div>
              <button onClick={closeMemberModal} aria-label="Close" className="text-text-secondary hover:text-foreground">✕</button>
            </div>

            {(() => {
              const lvl = getLevelInfo(xpForMember(viewingMember.id))
              return (
                <p className="text-sm text-text-secondary mb-4">
                  Lvl {lvl.level} · {lvl.progress} / {lvl.needed} XP · {completedCountForMember(viewingMember.id)} tasks completed
                </p>
              )
            })()}

            <div className="divide-y divide-neutral-800">
              {tasks.filter((t) => t.assigned_to_id === viewingMember.id).length === 0 && (
                <p className="text-sm text-text-secondary py-4">No active tasks.</p>
              )}
              {tasks
                .filter((t) => t.assigned_to_id === viewingMember.id)
                .map((task) =>
                  editingTaskId === task.id ? (
                    <div key={task.id} className="py-3 space-y-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand"
                      />
                      <textarea
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description (optional)"
                        rows={3}
                        className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand resize-y"
                      />
                      <select
                        value={editXP}
                        onChange={(e) => setEditXP(Number(e.target.value))}
                        className="w-full bg-background border border-border-default rounded px-3 py-2 text-sm outline-none focus:border-brand"
                      >
                        {XP_TIERS.map((tier) => (
                          <option key={tier.value} value={tier.value}>{tier.label}</option>
                        ))}
                      </select>
                      <div className="flex gap-2 justify-end">
                        <button
                          onClick={cancelEdit}
                          className="text-xs text-text-secondary hover:text-foreground px-3 py-1.5"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveTaskEdit}
                          className="text-xs bg-brand text-black font-semibold rounded px-3 py-1.5"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={task.id} className="flex items-center justify-between gap-3 py-3">
                      <p className="text-sm">{task.name}</p>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-brand whitespace-nowrap">+{task.xp} XP</span>
                        <button
                          onClick={() => startEdit(task)}
                          className="text-xs text-text-secondary hover:text-brand transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => removeTaskFromModal(task.id, task.name)}
                          aria-label={`Remove "${task.name}"`}
                          className="text-neutral-500 hover:text-red-500 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                )}
            </div>
          </div>
        </div>
      )}

      {showStudioLevels && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4"
          onClick={() => setShowStudioLevels(false)}
        >
          <div
            className="w-full max-w-md bg-elevated border border-border-default rounded-lg p-6 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold">About Studio Levels</h3>
              <button onClick={() => setShowStudioLevels(false)} aria-label="Close" className="text-text-secondary hover:text-foreground">X</button>
            </div>

            <div className="space-y-4 text-sm text-neutral-300">
              <p>
                Every completed task earns XP, which feeds two separate progress bars: your own personal level and the studio&apos;s overall level.
              </p>
              <div>
                <p className="font-semibold text-foreground md-1">Personal levels</p>
                <p>Each team member levels up individually from the tasks assigned to them. Level 1 takes 300 XP, and each level after needs 150 more than the last (300, 450, 600, and so on).</p>
              </div>
              <div>
                <p className="font-semibold text-foreground md-1">Studio levels</p>
                <p>The studio levels up as a team, combining everyone&apos;s XP. Studio Level 1 takes 1,000 XP, and each level after needs 500 more than the last (1,000, 1,500, 2,000, and so on).</p>
              </div>
              <div>
                <p className="font-semibold text-foreground md-1">Rewards</p>
                <p>Each studio level unlocks a reward - Level 1 unlocks a custom studio mug and a new reward slot.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}