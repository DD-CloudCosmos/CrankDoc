import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import DiagnoseTreePage from './page'
import * as diagnosticJob from '@/lib/diagnosticJob'
import { createServerClient } from '@/lib/supabase/server'

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
}))

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

const mockTreeRow = {
  id: 'tree-1',
  motorcycle_id: 'moto-1',
  title: "Engine Won't Start",
  description: 'Diagnosis for non-starting engine.',
  category: 'electrical',
  difficulty: 'beginner',
  tree_data: {
    nodes: [
      {
        id: 'start',
        type: 'question',
        text: 'Does the engine turn over?',
        safety: 'green',
        options: [
          { text: 'Yes', next: 'solution1' },
          { text: 'No', next: 'solution2' },
        ],
      },
      {
        id: 'solution1',
        type: 'solution',
        text: 'Check spark plugs',
        safety: 'yellow',
        action: 'Replace spark plugs',
        details: 'Remove and inspect spark plugs.',
      },
      {
        id: 'solution2',
        type: 'solution',
        text: 'Check battery',
        safety: 'green',
        action: 'Charge battery',
        details: 'Use a battery charger.',
      },
    ],
  },
  created_at: '2024-01-01T00:00:00Z',
}

const mockUniversalTree = {
  ...mockTreeRow,
  id: 'tree-universal',
  motorcycle_id: null as string | null,
  title: 'General Maintenance',
}

const mockMotorcycle = {
  id: 'moto-1',
  make: 'Honda',
  model: 'CBR600RR',
}

function makeClientForTree(tree: typeof mockTreeRow | typeof mockUniversalTree, motorcycle: typeof mockMotorcycle | null = mockMotorcycle) {
  return {
    from: vi.fn((table: string) => {
      if (table === 'diagnostic_trees') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn(() => ({
                data: tree,
                error: null,
              })),
            })),
          })),
        }
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(() => ({
              data: motorcycle,
              error: motorcycle ? null : { code: 'PGRST116', message: 'Not found' },
            })),
          })),
        })),
      }
    }),
  }
}

describe('DiagnoseTreePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the tree title and description', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockTreeRow) as never)

    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-1' }) }))
    expect(screen.getByText("Engine Won't Start")).toBeInTheDocument()
    expect(screen.getByText('Diagnosis for non-starting engine.')).toBeInTheDocument()
  })

  it('renders the TreeWalker with the first node', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockTreeRow) as never)

    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-1' }) }))
    expect(screen.getByText('Does the engine turn over?')).toBeInTheDocument()
    expect(screen.getByText('Yes')).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
  })

  it('shows motorcycle name when motorcycle exists', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockTreeRow) as never)

    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-1' }) }))
    expect(screen.getByText(/Honda CBR600RR/)).toBeInTheDocument()
  })

  it('labels general guidance with the requested exact variant and keeps it general', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockUniversalTree, { ...mockMotorcycle, generation: '2007–2012' } as typeof mockMotorcycle) as never)
    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-universal' }), searchParams: Promise.resolve({ bike: 'moto-1' }) }))
    expect(screen.getByText('Honda CBR600RR · 2007–2012 · General guide')).toBeInTheDocument()
    expect(screen.getByRole('link', {name:/back to symptoms/i})).toHaveAttribute('href','/diagnose?bike=moto-1')
  })

  it.each([
    { tree: mockUniversalTree, bike: 'moto-1', scope: 'General troubleshooting; the bike is context only' },
    { tree: mockTreeRow, bike: 'different-requested-bike', scope: 'Model-specific guide for the listed bike' },
  ])('exports the guide association rather than inferring scope from bike context ($scope)', async ({ tree, bike, scope }) => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(tree) as never)
    const report = vi.spyOn(diagnosticJob, 'buildJobReport')
    const originalURL = URL
    vi.stubGlobal('URL', class extends originalURL {
      static createObjectURL = vi.fn(() => 'blob:fictional')
      static revokeObjectURL = vi.fn()
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.useFakeTimers()
    try {
      render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: tree.id }), searchParams: Promise.resolve({ bike }) }))
      fireEvent.click(screen.getByText('Diagnostic job card').closest('summary')!)
      fireEvent.click(screen.getByRole('button', { name: 'Export job report' }))
      expect(click).toHaveBeenCalledOnce()
      expect(report.mock.results[0]?.value).toContain(`Guide scope: ${scope}`)
      expect(report.mock.results[0]?.value).toContain('Bike: Honda CBR600RR')
      vi.runAllTimers()
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
      report.mockRestore()
      click.mockRestore()
    }
  })

  it('renders step indicator at step 3', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockTreeRow) as never)

    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-1' }) }))
    expect(screen.getByText('Select')).toBeInTheDocument()
    expect(screen.getByText('Symptom')).toBeInTheDocument()
    expect(screen.getByText('Fix')).toBeInTheDocument()
  })

  it('back link goes to /diagnose?bike=<motorcycle_id> when tree has motorcycle', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockTreeRow) as never)

    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-1' }) }))
    const backLink = screen.getByRole('link', { name: /back to symptoms/i })
    expect(backLink).toHaveAttribute('href', '/diagnose?bike=moto-1')
  })

  it('back link returns to the general symptom list when no motorcycle', async () => {
    vi.mocked(createServerClient).mockReturnValue(makeClientForTree(mockUniversalTree, null) as never)

    render(await DiagnoseTreePage({ params: Promise.resolve({ treeId: 'tree-universal' }) }))
    const backLink = screen.getByRole('link', { name: /back to symptoms/i })
    expect(backLink).toHaveAttribute('href', '/diagnose?bike=general')
  })
})
