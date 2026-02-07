'use client'

import { useState, useCallback, useMemo } from 'react'
import { callAIAgent, uploadFiles } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  FiUpload,
  FiLoader,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiFilter,
  FiX
} from 'react-icons/fi'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

// TypeScript Interfaces based on actual agent response
interface EmailLead {
  email: string
  emailType: 'business' | 'free'
  playbookTitle: string
  date: string
  week: string
  month: string
  year: string
}

interface PlaybookBreakdown {
  [key: string]: {
    total: number
    business: number
    free: number
  }
}

interface Summary {
  totalLeads: number
  businessLeads: number
  freeLeads: number
  playbookBreakdown: PlaybookBreakdown
}

interface AgentResult {
  emails: EmailLead[]
  summary: Summary
}

type SortField = 'email' | 'emailType' | 'playbookTitle' | 'date'
type SortDirection = 'asc' | 'desc'

const AGENT_ID = '6986e8372bbf2672a222c2f6'

export default function Home() {
  // State management
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<AgentResult | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  // Filter state
  const [emailTypeFilter, setEmailTypeFilter] = useState<'all' | 'business' | 'free'>('all')
  const [weekFilter, setWeekFilter] = useState<string>('all')
  const [monthFilter, setMonthFilter] = useState<string>('all')
  const [yearFilter, setYearFilter] = useState<string>('all')

  // Table state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [sortField, setSortField] = useState<SortField>('date')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

  // File upload handlers
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0]
      if (selectedFile.type === 'text/csv' || selectedFile.name.endsWith('.csv')) {
        setFile(selectedFile)
        setError(null)
      } else {
        setError('Please upload a CSV file')
      }
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0]
      if (droppedFile.type === 'text/csv' || droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile)
        setError(null)
      } else {
        setError('Please upload a CSV file')
      }
    }
  }

  // Analyze emails
  const handleAnalyze = async () => {
    if (!file) {
      setError('Please select a CSV file first')
      return
    }

    setLoading(true)
    setError(null)

    try {
      // Upload file
      const uploadResult = await uploadFiles(file)

      console.log('Upload result:', JSON.stringify(uploadResult, null, 2))

      if (!uploadResult.success) {
        setError(uploadResult.error || 'Failed to upload file')
        setLoading(false)
        return
      }

      // Call agent with uploaded file
      const result = await callAIAgent(
        `Analyze the uploaded CSV file containing email lead data. The CSV has columns: Email, Playbook Title, and Date.

Please categorize each email as either "business" (corporate domains like company.com, corp.io) or "free" (Gmail, Yahoo, Hotmail, Outlook, Proton, etc.).

Extract the following information for each email:
- Email address
- Email type (business or free)
- Playbook title
- Date (ISO format YYYY-MM-DD)
- Week (format: YYYY-WXX)
- Month (format: YYYY-MM)
- Year (format: YYYY)

Also provide summary statistics:
- Total number of leads
- Number of business emails
- Number of free emails
- Breakdown by playbook showing total, business, and free counts for each playbook

Return the data in JSON format with "emails" array and "summary" object.`,
        AGENT_ID,
        { assets: uploadResult.asset_ids }
      )

      console.log('Agent result:', JSON.stringify(result, null, 2))

      if (result.success && result.response.status === 'success') {
        setData(result.response.result as AgentResult)
        setCurrentPage(1) // Reset to first page
      } else {
        const errorMsg = result.response.message || result.error || 'Failed to analyze emails'
        console.error('Agent error:', errorMsg)
        setError(errorMsg)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  // Extract unique filter values
  const filterOptions = useMemo(() => {
    if (!data?.emails) return { weeks: [], months: [], years: [] }

    const weeks = Array.from(new Set(data.emails.map(e => e.week))).sort()
    const months = Array.from(new Set(data.emails.map(e => e.month))).sort()
    const years = Array.from(new Set(data.emails.map(e => e.year))).sort()

    return { weeks, months, years }
  }, [data])

  // Filter and sort data
  const filteredAndSortedData = useMemo(() => {
    if (!data?.emails) return []

    let filtered = [...data.emails]

    // Apply filters
    if (emailTypeFilter !== 'all') {
      filtered = filtered.filter(e => e.emailType === emailTypeFilter)
    }
    if (weekFilter !== 'all') {
      filtered = filtered.filter(e => e.week === weekFilter)
    }
    if (monthFilter !== 'all') {
      filtered = filtered.filter(e => e.month === monthFilter)
    }
    if (yearFilter !== 'all') {
      filtered = filtered.filter(e => e.year === yearFilter)
    }

    // Sort
    filtered.sort((a, b) => {
      let aVal = a[sortField]
      let bVal = b[sortField]

      if (sortField === 'date') {
        aVal = new Date(a.date).getTime()
        bVal = new Date(b.date).getTime()
      }

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1
      return 0
    })

    return filtered
  }, [data, emailTypeFilter, weekFilter, monthFilter, yearFilter, sortField, sortDirection])

  // Paginated data
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    return filteredAndSortedData.slice(startIndex, endIndex)
  }, [filteredAndSortedData, currentPage, itemsPerPage])

  const totalPages = Math.ceil(filteredAndSortedData.length / itemsPerPage)

  // Chart data from filtered results
  const chartData = useMemo(() => {
    if (!data?.summary.playbookBreakdown) return []

    // Calculate counts based on filtered data
    const playbookCounts: { [key: string]: number } = {}
    filteredAndSortedData.forEach(email => {
      playbookCounts[email.playbookTitle] = (playbookCounts[email.playbookTitle] || 0) + 1
    })

    return Object.entries(playbookCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
  }, [data, filteredAndSortedData])

  // Filtered summary stats
  const filteredSummary = useMemo(() => {
    const businessCount = filteredAndSortedData.filter(e => e.emailType === 'business').length
    const freeCount = filteredAndSortedData.filter(e => e.emailType === 'free').length
    const total = filteredAndSortedData.length

    return {
      total,
      business: businessCount,
      free: freeCount,
      businessPercent: total > 0 ? ((businessCount / total) * 100).toFixed(1) : '0',
      freePercent: total > 0 ? ((freeCount / total) * 100).toFixed(1) : '0',
    }
  }, [filteredAndSortedData])

  // Clear all filters
  const clearFilters = () => {
    setEmailTypeFilter('all')
    setWeekFilter('all')
    setMonthFilter('all')
    setYearFilter('all')
    setCurrentPage(1)
  }

  // Toggle sort
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  // Export filtered data
  const handleExport = () => {
    if (!filteredAndSortedData.length) return

    const csvContent = [
      ['Email Address', 'Email Type', 'Playbook Title', 'Date', 'Week', 'Month', 'Year'],
      ...filteredAndSortedData.map(e => [
        e.email,
        e.emailType,
        e.playbookTitle,
        e.date,
        e.week,
        e.month,
        e.year
      ])
    ].map(row => row.join(','))
      .join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `email-leads-export-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-bold text-gray-900">Email Lead Segmentation</h1>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* File Upload Section */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Upload CSV File</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-300 hover:border-gray-400'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <FiUpload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
              <div className="mb-4">
                <label htmlFor="file-upload" className="cursor-pointer">
                  <span className="text-blue-600 hover:text-blue-500 font-medium">
                    Click to upload
                  </span>
                  <span className="text-gray-600"> or drag and drop</span>
                  <input
                    id="file-upload"
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              <p className="text-sm text-gray-500">CSV files only (Email, Playbook Title, Date columns required)</p>

              {file && (
                <div className="mt-4 inline-flex items-center gap-2 bg-gray-100 px-4 py-2 rounded-lg">
                  <span className="text-sm text-gray-700">{file.name}</span>
                  <button
                    onClick={() => setFile(null)}
                    className="text-gray-500 hover:text-gray-700"
                  >
                    <FiX className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center gap-4">
              <Button
                onClick={handleAnalyze}
                disabled={!file || loading}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {loading ? (
                  <>
                    <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  'Analyze Emails'
                )}
              </Button>

              {error && (
                <div className="flex-1 text-sm text-red-600 bg-red-50 px-4 py-2 rounded-lg">
                  {error}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {data && (
          <>
            {/* Filter Bar */}
            <Card className="mb-6">
              <CardContent className="pt-6">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <FiFilter className="h-4 w-4 text-gray-500" />
                    <span className="text-sm font-medium text-gray-700">Filters:</span>
                  </div>

                  {/* Email Type Toggle */}
                  <div className="flex gap-2">
                    {(['all', 'business', 'free'] as const).map((type) => (
                      <button
                        key={type}
                        onClick={() => {
                          setEmailTypeFilter(type)
                          setCurrentPage(1)
                        }}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          emailTypeFilter === type
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {type.charAt(0).toUpperCase() + type.slice(1)}
                      </button>
                    ))}
                  </div>

                  {/* Week Filter */}
                  <Select value={weekFilter} onValueChange={(val) => { setWeekFilter(val); setCurrentPage(1) }}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="All Weeks" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Weeks</SelectItem>
                      {filterOptions.weeks.map((week) => (
                        <SelectItem key={week} value={week}>
                          {week}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Month Filter */}
                  <Select value={monthFilter} onValueChange={(val) => { setMonthFilter(val); setCurrentPage(1) }}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="All Months" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Months</SelectItem>
                      {filterOptions.months.map((month) => (
                        <SelectItem key={month} value={month}>
                          {month}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Year Filter */}
                  <Select value={yearFilter} onValueChange={(val) => { setYearFilter(val); setCurrentPage(1) }}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="All Years" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Years</SelectItem>
                      {filterOptions.years.map((year) => (
                        <SelectItem key={year} value={year}>
                          {year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Clear Filters */}
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                    className="ml-auto"
                  >
                    Clear Filters
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Panel - Data Table (65% / 2 columns) */}
              <div className="lg:col-span-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>Email Leads</CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleExport}
                      disabled={filteredAndSortedData.length === 0}
                    >
                      <FiDownload className="mr-2 h-4 w-4" />
                      Export CSV
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {filteredAndSortedData.length === 0 ? (
                      <div className="text-center py-12 text-gray-500">
                        No emails match the current filters
                      </div>
                    ) : (
                      <>
                        {/* Table */}
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead className="bg-gray-50 border-b border-gray-200">
                              <tr>
                                <th
                                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                                  onClick={() => handleSort('email')}
                                >
                                  Email Address {sortField === 'email' && (sortDirection === 'asc' ? '↑' : '↓')}
                                </th>
                                <th
                                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                                  onClick={() => handleSort('emailType')}
                                >
                                  Type {sortField === 'emailType' && (sortDirection === 'asc' ? '↑' : '↓')}
                                </th>
                                <th
                                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                                  onClick={() => handleSort('playbookTitle')}
                                >
                                  Playbook {sortField === 'playbookTitle' && (sortDirection === 'asc' ? '↑' : '↓')}
                                </th>
                                <th
                                  className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                                  onClick={() => handleSort('date')}
                                >
                                  Date {sortField === 'date' && (sortDirection === 'asc' ? '↑' : '↓')}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {paginatedData.map((email, idx) => (
                                <tr key={idx} className="hover:bg-gray-50">
                                  <td className="px-4 py-3 text-sm text-gray-900">{email.email}</td>
                                  <td className="px-4 py-3 text-sm">
                                    <span
                                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                        email.emailType === 'business'
                                          ? 'bg-blue-100 text-blue-800'
                                          : 'bg-gray-100 text-gray-800'
                                      }`}
                                    >
                                      {email.emailType === 'business' ? 'Business' : 'Free'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-sm text-gray-900">{email.playbookTitle}</td>
                                  <td className="px-4 py-3 text-sm text-gray-500">{email.date}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Pagination */}
                        <div className="mt-4 flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <span className="text-sm text-gray-700">
                              Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
                              {Math.min(currentPage * itemsPerPage, filteredAndSortedData.length)} of{' '}
                              {filteredAndSortedData.length} emails
                            </span>

                            <Select
                              value={itemsPerPage.toString()}
                              onValueChange={(val) => {
                                setItemsPerPage(Number(val))
                                setCurrentPage(1)
                              }}
                            >
                              <SelectTrigger className="w-[100px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="10">10 / page</SelectItem>
                                <SelectItem value="25">25 / page</SelectItem>
                                <SelectItem value="50">50 / page</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                              disabled={currentPage === 1}
                            >
                              <FiChevronLeft className="h-4 w-4" />
                            </Button>
                            <span className="text-sm text-gray-700">
                              Page {currentPage} of {totalPages}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                              disabled={currentPage === totalPages}
                            >
                              <FiChevronRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Right Panel - Analytics (35% / 1 column) */}
              <div className="lg:col-span-1">
                <Card className="mb-6">
                  <CardHeader>
                    <CardTitle>Summary Statistics</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* Total Leads */}
                      <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg">
                        <div className="text-sm font-medium text-blue-900">Total Leads</div>
                        <div className="text-3xl font-bold text-blue-700 mt-1">
                          {filteredSummary.total}
                        </div>
                      </div>

                      {/* Business Emails */}
                      <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg">
                        <div className="text-sm font-medium text-green-900">Business Emails</div>
                        <div className="flex items-baseline gap-2 mt-1">
                          <div className="text-3xl font-bold text-green-700">
                            {filteredSummary.business}
                          </div>
                          <div className="text-sm text-green-600">
                            ({filteredSummary.businessPercent}%)
                          </div>
                        </div>
                      </div>

                      {/* Free Emails */}
                      <div className="bg-gradient-to-br from-gray-50 to-gray-100 p-4 rounded-lg">
                        <div className="text-sm font-medium text-gray-900">Free Emails</div>
                        <div className="flex items-baseline gap-2 mt-1">
                          <div className="text-3xl font-bold text-gray-700">
                            {filteredSummary.free}
                          </div>
                          <div className="text-sm text-gray-600">
                            ({filteredSummary.freePercent}%)
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Chart */}
                <Card>
                  <CardHeader>
                    <CardTitle>Leads by Playbook</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {chartData.length === 0 ? (
                      <div className="text-center py-12 text-gray-500">
                        No data to display
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart
                          data={chartData}
                          layout="vertical"
                          margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={120}
                            tick={{ fontSize: 12 }}
                          />
                          <Tooltip />
                          <Bar dataKey="count" fill="#3b82f6" name="Leads" />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}

        {/* Empty State */}
        {!data && !loading && (
          <Card>
            <CardContent className="py-12">
              <div className="text-center text-gray-500">
                <FiUpload className="mx-auto h-16 w-16 mb-4 text-gray-400" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  Upload a CSV file to get started
                </h3>
                <p className="text-sm">
                  Analyze your email leads and get insights on business vs. free email distribution
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
