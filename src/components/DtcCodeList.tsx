'use client'

import Link from 'next/link'

import { useState, useEffect, useRef, Fragment } from 'react'
import { DtcSearch } from '@/components/DtcSearch'
import { DtcCategoryFilter } from '@/components/DtcCategoryFilter'
import { DtcManufacturerFilter } from '@/components/DtcManufacturerFilter'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableHead, TableHeader, TableRow, TableCell } from '@/components/ui/table'
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react'
import type { DtcCode } from '@/types/database.types'

interface DtcApiResponse {
  codes: DtcCode[]
  total: number
  page: number
  totalPages: number
}

import { SEVERITY_STYLES } from '@/lib/badgeStyles'

interface DtcCodeListProps {
  /** Pre-fill the search, e.g. from /dtc?q=P0107 */
  initialQuery?: string
}

export function DtcCodeList({ initialQuery = '' }: DtcCodeListProps) {
  const [codes, setCodes] = useState<DtcCode[]>([])
  // Which filters the data on screen belongs to. While that differs from the
  // current filters a request is on its way, so the list shows as loading.
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [lastError, setLastError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState(initialQuery)
  const [category, setCategory] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [total, setTotal] = useState(0)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const requestKey = JSON.stringify([searchQuery, category, manufacturer, page])
  const loading = loadedKey !== requestKey
  const error = loading ? null : lastError

  useEffect(() => {
    // Ignore a response that arrives after the filters have changed again
    let cancelled = false

    async function load() {
      try {
        const params = new URLSearchParams()
        if (searchQuery) params.set('q', searchQuery)
        if (category) params.set('category', category)
        if (manufacturer) params.set('manufacturer', manufacturer)
        params.set('page', String(page))
        params.set('limit', '20')

        const response = await fetch(`/api/dtc?${params.toString()}`)
        if (!response.ok) {
          throw new Error('Failed to fetch DTC codes')
        }

        const data: DtcApiResponse = await response.json()
        if (cancelled) return
        setCodes(data.codes)
        setTotal(data.total)
        setTotalPages(data.totalPages)
        setLastError(null)
      } catch {
        if (cancelled) return
        setLastError('Failed to load DTC codes. Please try again.')
        setCodes([])
      } finally {
        if (!cancelled) setLoadedKey(requestKey)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [searchQuery, category, manufacturer, page, requestKey])

  const handleSearch = (query: string) => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
    }
    debounceTimer.current = setTimeout(() => {
      setSearchQuery(query)
      setPage(1)
    }, 300)
  }

  const handleCategoryChange = (cat: string) => {
    setCategory(cat)
    setPage(1)
  }

  const handleManufacturerChange = (mfr: string) => {
    setManufacturer(mfr)
    setPage(1)
  }

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  return (
    <div className="space-y-4">
      <DtcSearch onSearch={handleSearch} defaultValue={initialQuery} />
      <DtcCategoryFilter activeCategory={category} onChange={handleCategoryChange} />
      <DtcManufacturerFilter activeManufacturer={manufacturer} onChange={handleManufacturerChange} />

      {loading && (
        <div className="flex items-center justify-center p-8" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">Loading DTC codes...</span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[14px] bg-danger-background p-8 text-center">
          <p className="text-danger-foreground">{error}</p>
        </div>
      )}

      {!loading && !error && codes.length === 0 && (
        <div className="rounded-[20px] bg-card p-10 text-center shadow-card">
          <p className="text-muted-foreground">
            {searchQuery || category || manufacturer ? 'No DTC codes match your search' : 'No DTC codes available'}
          </p>
        </div>
      )}

      {!loading && !error && codes.length > 0 && (
        <>
          <p className="text-[15px] text-muted-foreground" aria-live="polite">
            Showing {codes.length} of {total} codes
          </p>
          <div className="overflow-hidden rounded-[20px] bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"></TableHead>
                <TableHead>Code</TableHead>
                <TableHead className="hidden sm:table-cell">Manufacturer</TableHead>
                <TableHead className="hidden sm:table-cell w-[120px]">Severity</TableHead>
                <TableHead className="hidden md:table-cell w-[120px]">Category</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {codes.map((code) => {
                const isExpanded = expandedIds.has(code.id)
                const severityConfig = code.severity ? SEVERITY_STYLES[code.severity] : null

                return (
                  <Fragment key={code.id}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => toggleExpanded(code.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          toggleExpanded(code.id)
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-expanded={isExpanded}
                      data-testid="dtc-row"
                    >
                      <TableCell className="w-8 pr-0">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-medium">{code.code}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {code.manufacturer && (
                          <Badge variant="secondary" className="text-xs">
                            {code.manufacturer}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {severityConfig && (
                          <Badge variant="outline" className={`min-w-[80px] ${severityConfig.badgeClass}`}>
                            <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${severityConfig.dotClass}`} />
                            {severityConfig.label}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {code.category && (
                          <Badge variant="outline" className="min-w-[80px]">{code.category}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate">{code.description}</TableCell>
                    </TableRow>
                    {isExpanded && (
                      <TableRow key={`${code.id}-detail`} data-testid="dtc-detail">
                        <TableCell />
                        <TableCell colSpan={5} className="bg-background/60">
                          <div className="space-y-3 py-2">
                            <p className="text-sm text-foreground">{code.description}</p>

                            {/* Mobile-only: show manufacturer, severity, category */}
                            <div className="flex flex-wrap gap-2 sm:hidden">
                              {code.manufacturer && (
                                <Badge variant="secondary" className="text-xs">
                                  {code.manufacturer}
                                </Badge>
                              )}
                              {severityConfig && (
                                <Badge variant="outline" className={severityConfig.badgeClass}>
                                  <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${severityConfig.dotClass}`} />
                                  {severityConfig.label}
                                </Badge>
                              )}
                              {code.category && (
                                <Badge variant="outline">{code.category}</Badge>
                              )}
                            </div>

                            {code.system && (
                              <p className="text-sm">
                                <span className="font-medium text-muted-foreground">System:</span>{' '}
                                <span className="text-foreground">{code.system}</span>
                              </p>
                            )}

                            {code.diagnostic_method && (
                              <p className="text-sm">
                                <span className="font-medium text-muted-foreground">Read with:</span>{' '}
                                <span className="text-foreground">{code.diagnostic_method}</span>
                              </p>
                            )}

                            {code.common_causes && code.common_causes.length > 0 && (
                              <div>
                                <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                                  Common Causes
                                </p>
                                <ul className="space-y-1">
                                  {code.common_causes.map((cause) => (
                                    <li key={cause} className="text-sm text-foreground">
                                      {cause}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <p className="text-[13px] text-muted-foreground">A code narrows a system or circuit; it does not prove a component has failed. Confirm the exact model and manufacturer reference before replacing parts.</p>
                            <Link className="inline-block text-link underline" href="/diagnose">Choose your bike and start guided diagnosis</Link>
                            {code.fix_reference && (
                              <div className="border-t border-separator pt-3">
                                <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">
                                  Fix Reference
                                </p>
                                <p className="text-sm text-foreground">{code.fix_reference}</p>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
