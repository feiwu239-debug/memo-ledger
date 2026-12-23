<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Wallet, TrendingDown, TrendingUp, Plus, Search, CalendarDays, Sparkles, ArrowUpRight, Coffee, Car, ShoppingBag, Utensils, MoreHorizontal, Pencil, Trash2, LogOut, Eye, EyeOff } from 'lucide-vue-next'

type LedgerEntry = {
  id: string
  title: string
  categoryId: string | null
  category: string
  accountId: string | null
  account: string
  time: string
  amountMinor: number
  type: 'expense' | 'income'
  iconKey: 'utensils' | 'car' | 'coffee' | 'shopping' | 'income' | 'other'
  color: string
  occurredAt: string
}
type LedgerCategory = { id: string; name: string; type: 'expense' | 'income'; icon: string | null; color: string | null; sortOrder: number }
type AccountType = 'cash' | 'bank' | 'e_wallet' | 'other'
type LedgerAccount = { id: string; name: string; type: AccountType; openingBalanceMinor: number; balanceMinor: number; icon?: string | null; color?: string | null; sortOrder?: number; isArchived: boolean; entryCount: number }
type LedgerTransfer = { id: string; fromAccountId: string; fromAccount: string; toAccountId: string; toAccount: string; amountMinor: number; note: string; occurredAt: string; createdAt: string }

const monthLabel = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' }).format(new Date())
const route = useRoute()
const pageTitles: Record<string, string> = {
  dashboard: '总览',
  entries: '账单明细',
  analytics: '统计分析',
  budgets: '预算管理',
  accounts: '账户管理',
  transfers: '账户转账',
  categories: '分类管理',
}
const currentPageTitle = computed(() => pageTitles[String(route.name)] || '总览')
const iconMap = { utensils: Utensils, car: Car, coffee: Coffee, shopping: ShoppingBag, income: TrendingUp, other: MoreHorizontal }
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api'
const TOKEN_KEY = 'memo-ledger.auth-token.v1'
const today = new Date()
const entries = ref<LedgerEntry[]>([])
const categories = ref<LedgerCategory[]>([])
const accounts = ref<LedgerAccount[]>([])
const transfers = ref<LedgerTransfer[]>([])
const entryKeyword = ref('')
const entryTypeFilter = ref<'all' | 'expense' | 'income'>('all')
const entryCategoryFilter = ref('all')
const analyticsMonth = ref(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`)
type Budget = { id: string; month: string; category: string | null; amountMinor: number; spentMinor: number }
const budgets = ref<Budget[]>([])
const budgetMonth = ref(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`)
const budgetCategoryId = ref('')
const budgetAmount = ref('')
const budgetSaving = ref(false)
const budgetLoading = ref(false)
const token = ref(localStorage.getItem(TOKEN_KEY) || '')
const userEmail = ref('')
const authMode = ref<'login' | 'register'>('register')
const authEmail = ref('')
const authPassword = ref('')
const showAuthPassword = ref(false)
const authError = ref('')
const authLoading = ref(false)
const isAuthenticated = ref(false)
const pageError = ref('')
const saving = ref(false)
const showAdd = ref(false)
const note = ref('')
const amount = ref('')
const entryCategoryId = ref('')
const entryAccountId = ref('')
const entryType = ref<'expense' | 'income'>('expense')
const editingId = ref<string | null>(null)
const categoryName = ref('')
const categoryType = ref<'expense' | 'income'>('expense')
const editingCategoryId = ref<string | null>(null)
const categorySaving = ref(false)
const categoryLoading = ref(false)
const accountName = ref('')
const accountType = ref<AccountType>('cash')
const accountOpeningBalance = ref('0')
const editingAccountId = ref<string | null>(null)
const accountSaving = ref(false)
const accountLoading = ref(false)
const transferFromAccountId = ref('')
const transferToAccountId = ref('')
const transferAmount = ref('')
const transferNote = ref('')
const transferOccurredAt = ref(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16))
const transferSaving = ref(false)
const transferLoading = ref(false)
watch(transferFromAccountId, (accountId) => {
  if (transferToAccountId.value === accountId) {
    transferToAccountId.value = activeAccounts.value.find((item) => item.id !== accountId)?.id || ''
  }
})
const monthEntries = computed(() => entries.value.filter((item) => {
  const date = new Date(item.occurredAt)
  return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth()
}))
const totalExpenseMinor = computed(() => monthEntries.value.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.amountMinor, 0))
const totalIncomeMinor = computed(() => monthEntries.value.filter((item) => item.type === 'income').reduce((sum, item) => sum + item.amountMinor, 0))
const balanceMinor = computed(() => totalIncomeMinor.value - totalExpenseMinor.value)
const dailyExpenseMinor = computed(() => Math.round(totalExpenseMinor.value / Math.max(today.getDate(), 1)))
const entryCategories = computed(() => [...new Set(entries.value.map((item) => item.category))].sort((a, b) => a.localeCompare(b, 'zh-CN')))
const filteredEntries = computed(() => {
  const keyword = entryKeyword.value.trim().toLocaleLowerCase()
  return entries.value.filter((item) => {
    const matchesKeyword = !keyword || `${item.title} ${item.category} ${item.account}`.toLocaleLowerCase().includes(keyword)
    const matchesType = entryTypeFilter.value === 'all' || item.type === entryTypeFilter.value
    const matchesCategory = entryCategoryFilter.value === 'all' || item.category === entryCategoryFilter.value
    return matchesKeyword && matchesType && matchesCategory
  })
})
const analyticsMonthDate = computed(() => {
  const [year, month] = analyticsMonth.value.split('-').map(Number)
  return new Date(year, month - 1, 1)
})
const analyticsEntries = computed(() => entries.value.filter((item) => {
  const date = new Date(item.occurredAt)
  return date.getFullYear() === analyticsMonthDate.value.getFullYear() && date.getMonth() === analyticsMonthDate.value.getMonth()
}))
const analyticsExpenseMinor = computed(() => analyticsEntries.value.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.amountMinor, 0))
const analyticsIncomeMinor = computed(() => analyticsEntries.value.filter((item) => item.type === 'income').reduce((sum, item) => sum + item.amountMinor, 0))
const analyticsBalanceMinor = computed(() => analyticsIncomeMinor.value - analyticsExpenseMinor.value)
const analyticsCategoryTotals = computed(() => {
  const totals = new Map<string, number>()
  analyticsEntries.value.filter((item) => item.type === 'expense').forEach((item) => totals.set(item.category, (totals.get(item.category) || 0) + item.amountMinor))
  return [...totals.entries()].map(([name, amountMinor]) => ({ name, amountMinor, percent: analyticsExpenseMinor.value ? amountMinor / analyticsExpenseMinor.value * 100 : 0 }))
    .sort((a, b) => b.amountMinor - a.amountMinor)
})
const analyticsTrend = computed(() => Array.from({ length: 6 }, (_, index) => {
  const date = new Date(analyticsMonthDate.value.getFullYear(), analyticsMonthDate.value.getMonth() - 5 + index, 1)
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  const monthItems = entries.value.filter((item) => {
    const occurred = new Date(item.occurredAt)
    return occurred.getFullYear() === date.getFullYear() && occurred.getMonth() === date.getMonth()
  })
  return {
    key,
    label: `${date.getMonth() + 1}月`,
    income: monthItems.filter((item) => item.type === 'income').reduce((sum, item) => sum + item.amountMinor, 0),
    expense: monthItems.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.amountMinor, 0),
  }
}))
const analyticsTrendMax = computed(() => Math.max(1, ...analyticsTrend.value.flatMap((item) => [item.income, item.expense])))
const analyticsMonthOptions = computed(() => Array.from({ length: 12 }, (_, index) => {
  const date = new Date(today.getFullYear(), today.getMonth() - index, 1)
  return { value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`, label: `${date.getFullYear()}年${date.getMonth() + 1}月` }
}))
const budgetMonthOptions = analyticsMonthOptions
const expenseCategories = computed(() => categories.value.filter((item) => item.type === 'expense'))
const incomeCategories = computed(() => categories.value.filter((item) => item.type === 'income'))
const activeAccounts = computed(() => accounts.value.filter((item) => !item.isArchived))
const entryAccountOptions = computed(() => accounts.value.filter((item) => !item.isArchived || item.id === entryAccountId.value))
const totalAccountBalanceMinor = computed(() => accounts.value.filter((item) => !item.isArchived).reduce((sum, item) => sum + item.balanceMinor, 0))
const overallBudget = computed(() => budgets.value.find((item) => !item.category))
const budgetTotalMinor = computed(() => overallBudget.value?.amountMinor ?? budgets.value.reduce((sum, item) => sum + item.amountMinor, 0))
const budgetSpentMinor = computed(() => overallBudget.value?.spentMinor ?? budgets.value.reduce((sum, item) => sum + item.spentMinor, 0))
const budgetPercent = computed(() => budgetTotalMinor.value ? Math.min(100, budgetSpentMinor.value / budgetTotalMinor.value * 100) : 0)
const budgetRemainingMinor = computed(() => budgetTotalMinor.value - budgetSpentMinor.value)

function formatMoney(amountMinor: number) {
  return (amountMinor / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}), ...options.headers },
  })
  const result = await response.json().catch(() => ({})) as T & { message?: string }
  if (!response.ok) throw new Error(result.message || `请求失败 (${response.status})`)
  return result
}

async function loadEntries() {
  const result = await apiRequest<{ entries: LedgerEntry[] }>('/entries')
  entries.value = result.entries
}

async function loadCategories() {
  categoryLoading.value = true
  try {
    const result = await apiRequest<{ categories: LedgerCategory[] }>('/categories')
    categories.value = result.categories
  } finally {
    categoryLoading.value = false
  }
}

async function loadAccounts() {
  accountLoading.value = true
  try {
    const result = await apiRequest<{ accounts: LedgerAccount[] }>('/accounts')
    accounts.value = result.accounts
  } finally {
    accountLoading.value = false
  }
}

async function loadTransfers() {
  transferLoading.value = true
  try {
    const result = await apiRequest<{ transfers: LedgerTransfer[] }>('/transfers')
    transfers.value = result.transfers
  } finally {
    transferLoading.value = false
  }
}

async function loadBudgets() {
  budgetLoading.value = true
  try {
    const result = await apiRequest<{ budgets: Budget[] }>(`/budgets?month=${budgetMonth.value}`)
    budgets.value = result.budgets
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '预算加载失败'
  } finally {
    budgetLoading.value = false
  }
}

async function refreshLedgerData() {
  await Promise.all([loadEntries(), loadBudgets(), loadAccounts()])
}

async function saveBudget() {
  const amountValue = Number(budgetAmount.value)
  if (!Number.isFinite(amountValue) || amountValue <= 0) {
    pageError.value = '请输入有效的预算金额'
    return
  }
  budgetSaving.value = true
  pageError.value = ''
  try {
    await apiRequest('/budgets', { method: 'PUT', body: JSON.stringify({
      month: budgetMonth.value, categoryId: budgetCategoryId.value || null, amountMinor: Math.round(amountValue * 100),
    }) })
    budgetAmount.value = ''
    await loadBudgets()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '预算保存失败'
  } finally {
    budgetSaving.value = false
  }
}

async function deleteBudget(id: string) {
  if (!window.confirm('确定删除这项预算吗？')) return
  try {
    await apiRequest(`/budgets/${id}`, { method: 'DELETE' })
    await loadBudgets()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '预算删除失败'
  }
}

async function submitAuth() {
  authError.value = ''
  authLoading.value = true
  try {
    const result = await apiRequest<{ token: string; user: { email: string } }>(`/auth/${authMode.value}`, {
      method: 'POST', body: JSON.stringify({ email: authEmail.value, password: authPassword.value }),
    })
    token.value = result.token
    localStorage.setItem(TOKEN_KEY, result.token)
    userEmail.value = result.user.email
    authPassword.value = ''
    await loadEntries()
    await loadCategories()
    await loadAccounts()
    await loadTransfers()
    await loadBudgets()
    if (route.name === 'transfers') resetTransferForm()
    isAuthenticated.value = true
  } catch (error) {
    logout()
    authError.value = error instanceof Error ? error.message : '登录失败，请稍后重试'
  } finally {
    authLoading.value = false
  }
}

function logout() {
  token.value = ''
  userEmail.value = ''
  isAuthenticated.value = false
  entries.value = []
  categories.value = []
  accounts.value = []
  transfers.value = []
  budgets.value = []
  localStorage.removeItem(TOKEN_KEY)
}

function openCreate() {
  editingId.value = null
  note.value = ''
  amount.value = ''
  entryType.value = 'expense'
  entryCategoryId.value = categories.value.find((item) => item.type === 'expense' && item.name === '其他支出')?.id || expenseCategories.value[0]?.id || ''
  entryAccountId.value = activeAccounts.value[0]?.id || ''
  pageError.value = ''
  showAdd.value = true
}

function openEdit(item: LedgerEntry) {
  editingId.value = item.id
  note.value = item.title
  amount.value = (item.amountMinor / 100).toFixed(2)
  entryType.value = item.type
  entryCategoryId.value = item.categoryId || categories.value.find((candidate) => candidate.type === item.type && candidate.name === item.category)?.id || ''
  entryAccountId.value = item.accountId || activeAccounts.value[0]?.id || ''
  pageError.value = ''
  showAdd.value = true
}

function onEntryTypeChange() {
  const options = entryType.value === 'expense' ? expenseCategories.value : incomeCategories.value
  entryCategoryId.value = options.find((item) => item.name === (entryType.value === 'income' ? '其他收入' : '其他支出'))?.id || options[0]?.id || ''
}

async function saveEntry() {
  const value = Number(amount.value)
  if (!Number.isFinite(value) || value <= 0 || !note.value.trim()) {
    pageError.value = '请填写账单内容和有效金额'
    return
  }
  saving.value = true
  pageError.value = ''
  try {
    if (!entryCategoryId.value || !entryAccountId.value) {
      pageError.value = '请先选择分类和资金账户'
      return
    }
    const payload = { title: note.value.trim(), categoryId: entryCategoryId.value, accountId: entryAccountId.value, amountMinor: Math.round(value * 100), type: entryType.value }
    if (editingId.value) {
      await apiRequest(`/entries/${editingId.value}`, { method: 'PATCH', body: JSON.stringify(payload) })
    } else {
      await apiRequest('/entries', { method: 'POST', body: JSON.stringify(payload) })
    }
    await refreshLedgerData()
    showAdd.value = false
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '保存失败，请重试'
  } finally {
    saving.value = false
  }
}

async function deleteEntry(id: string) {
  if (!window.confirm('确定删除这条账单吗？')) return
  pageError.value = ''
  try {
    await apiRequest(`/entries/${id}`, { method: 'DELETE' })
    await refreshLedgerData()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '删除失败，请重试'
  }
}

function accountTypeLabel(type: AccountType) {
  return ({ cash: '现金', bank: '银行卡', e_wallet: '电子钱包', other: '其他' })[type]
}

function resetTransferForm() {
  transferFromAccountId.value = activeAccounts.value.find((item) => item.balanceMinor > 0)?.id || activeAccounts.value[0]?.id || ''
  transferToAccountId.value = activeAccounts.value.find((item) => item.id !== transferFromAccountId.value)?.id || ''
  transferAmount.value = ''
  transferNote.value = ''
  transferOccurredAt.value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

async function saveTransfer() {
  const value = Number(transferAmount.value)
  if (!transferFromAccountId.value || !transferToAccountId.value || transferFromAccountId.value === transferToAccountId.value) {
    pageError.value = '请选择不同的转出账户和转入账户'
    return
  }
  if (!Number.isFinite(value) || value <= 0) { pageError.value = '请输入有效的转账金额'; return }
  transferSaving.value = true
  pageError.value = ''
  try {
    await apiRequest('/transfers', { method: 'POST', body: JSON.stringify({
      fromAccountId: transferFromAccountId.value,
      toAccountId: transferToAccountId.value,
      amountMinor: Math.round(value * 100),
      note: transferNote.value.trim(),
      occurredAt: new Date(transferOccurredAt.value).toISOString(),
    }) })
    resetTransferForm()
    await Promise.all([loadTransfers(), loadAccounts()])
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '转账失败，请重试'
  } finally {
    transferSaving.value = false
  }
}

async function deleteTransfer(item: LedgerTransfer) {
  if (!window.confirm(`确定撤销这笔 ¥${formatMoney(item.amountMinor)} 的转账吗？撤销后会恢复转出账户余额。`)) return
  pageError.value = ''
  try {
    await apiRequest(`/transfers/${item.id}`, { method: 'DELETE' })
    await Promise.all([loadTransfers(), loadAccounts()])
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '撤销转账失败'
  }
}

function resetAccountForm() {
  editingAccountId.value = null
  accountName.value = ''
  accountType.value = 'cash'
  accountOpeningBalance.value = '0'
}

function editAccount(item: LedgerAccount) {
  editingAccountId.value = item.id
  accountName.value = item.name
  accountType.value = item.type
  accountOpeningBalance.value = (item.openingBalanceMinor / 100).toFixed(2)
}

async function saveAccount() {
  const name = accountName.value.trim()
  const openingBalance = Number(accountOpeningBalance.value)
  if (!name) { pageError.value = '请输入账户名称'; return }
  if (!Number.isFinite(openingBalance) || openingBalance < 0) { pageError.value = '期初余额不能小于 0'; return }
  accountSaving.value = true
  pageError.value = ''
  try {
    const payload = { name, type: accountType.value, openingBalanceMinor: Math.round(openingBalance * 100) }
    if (editingAccountId.value) {
      await apiRequest(`/accounts/${editingAccountId.value}`, { method: 'PATCH', body: JSON.stringify(payload) })
    } else {
      await apiRequest('/accounts', { method: 'POST', body: JSON.stringify(payload) })
    }
    resetAccountForm()
    await loadAccounts()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '账户保存失败'
  } finally {
    accountSaving.value = false
  }
}

async function toggleAccountArchive(item: LedgerAccount) {
  const action = item.isArchived ? '恢复启用' : '归档'
  if (!window.confirm(`确定${action}账户「${item.name}」吗？`)) return
  pageError.value = ''
  try {
    await apiRequest(`/accounts/${item.id}`, { method: 'PATCH', body: JSON.stringify({ isArchived: !item.isArchived }) })
    await loadAccounts()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : `账户${action}失败`
  }
}

async function deleteAccount(item: LedgerAccount) {
  if (!window.confirm(`确定删除账户「${item.name}」吗？仅没有关联账单的账户可以删除。`)) return
  pageError.value = ''
  try {
    await apiRequest(`/accounts/${item.id}`, { method: 'DELETE' })
    await loadAccounts()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '账户删除失败'
  }
}

function resetCategoryForm() {
  editingCategoryId.value = null
  categoryName.value = ''
  categoryType.value = 'expense'
}

function editCategory(item: LedgerCategory) {
  editingCategoryId.value = item.id
  categoryName.value = item.name
  categoryType.value = item.type
}

async function saveCategory() {
  const name = categoryName.value.trim()
  if (!name) { pageError.value = '请输入分类名称'; return }
  categorySaving.value = true
  pageError.value = ''
  try {
    if (editingCategoryId.value) {
      await apiRequest(`/categories/${editingCategoryId.value}`, { method: 'PATCH', body: JSON.stringify({ name }) })
    } else {
      await apiRequest('/categories', { method: 'POST', body: JSON.stringify({ name, type: categoryType.value }) })
    }
    resetCategoryForm()
    await Promise.all([loadCategories(), loadEntries(), loadBudgets()])
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '分类保存失败'
  } finally {
    categorySaving.value = false
  }
}

async function deleteCategory(item: LedgerCategory) {
  if (!window.confirm(`确定删除分类「${item.name}」吗？如果它已被账单或预算使用，系统会阻止删除。`)) return
  pageError.value = ''
  try {
    await apiRequest(`/categories/${item.id}`, { method: 'DELETE' })
    await loadCategories()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '分类删除失败'
  }
}

watch(() => route.name, (name, previousName) => {
  if (name === 'budgets' && previousName !== 'budgets' && isAuthenticated.value) {
    void loadBudgets()
  }
  if (name === 'accounts' && previousName !== 'accounts' && isAuthenticated.value) {
    void loadAccounts()
  }
  if (name === 'transfers' && previousName !== 'transfers' && isAuthenticated.value) {
    void Promise.all([loadTransfers(), loadAccounts()]).then(() => {
      if (!transferFromAccountId.value || !transferToAccountId.value) resetTransferForm()
    })
  }
})

onMounted(async () => {
  if (!token.value) return
  try {
    const result = await apiRequest<{ user: { email: string } }>('/auth/me')
    userEmail.value = result.user.email
    await loadEntries()
    await loadCategories()
    await loadAccounts()
    await loadTransfers()
    await loadBudgets()
    if (route.name === 'transfers') resetTransferForm()
    isAuthenticated.value = true
  } catch (error) {
    logout()
    authError.value = error instanceof Error ? error.message : '无法连接服务，请稍后重试'
  }
})
</script>

<template>
  <main v-if="!isAuthenticated" class="auth-shell">
    <form class="auth-card" @submit.prevent="submitAuth">
      <div class="auth-brand"><div class="brand-mark"><Wallet :size="22" /></div><span>Memo<span class="brand-light">Ledger</span></span></div>
      <div class="eyebrow">YOUR PERSONAL FINANCE SPACE</div>
      <h1>{{ authMode === 'register' ? '创建你的记账空间' : '欢迎回来' }}</h1>
      <p class="auth-subtitle">{{ authMode === 'register' ? '注册后即可在云端安全保存你的账单。' : '登录后继续管理你的收支记录。' }}</p>
      <label>邮箱地址<input v-model="authEmail" type="email" autocomplete="email" required placeholder="name@example.com" /></label>
      <label>登录密码<div class="password-input-wrap"><input v-model="authPassword" :type="showAuthPassword ? 'text' : 'password'" :autocomplete="authMode === 'register' ? 'new-password' : 'current-password'" minlength="10" maxlength="128" required placeholder="至少 10 位字符" /><button class="password-visibility-btn" type="button" :aria-label="showAuthPassword ? '隐藏密码' : '显示密码'" :title="showAuthPassword ? '隐藏密码' : '显示密码'" @click="showAuthPassword = !showAuthPassword"><EyeOff v-if="showAuthPassword" :size="18" /><Eye v-else :size="18" /></button></div></label>
      <p v-if="authError" class="form-error">{{ authError }}</p>
      <button class="primary-btn auth-submit" type="submit" :disabled="authLoading">{{ authLoading ? '请稍候…' : authMode === 'register' ? '创建账户' : '登录' }}</button>
      <p class="auth-switch">{{ authMode === 'register' ? '已经有账户？' : '还没有账户？' }}<button type="button" @click="authMode = authMode === 'register' ? 'login' : 'register'; authError = ''">{{ authMode === 'register' ? '直接登录' : '立即注册' }}</button></p>
      <small class="auth-security">密码经过 PBKDF2 哈希处理，不会以明文保存。</small>
    </form>
  </main>

  <main v-else class="app-shell">
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark"><Wallet :size="21" /></div><span>Memo<span class="brand-light">Ledger</span></span></div>
      <div class="side-label">工作台</div>
      <RouterLink :to="{ name: 'dashboard' }" class="nav-item" :class="{ active: route.name === 'dashboard' }"><span>◈</span> 总览</RouterLink>
      <RouterLink :to="{ name: 'entries' }" class="nav-item" :class="{ active: route.name === 'entries' }"><span>↕</span> 账单明细</RouterLink>
      <RouterLink :to="{ name: 'analytics' }" class="nav-item" :class="{ active: route.name === 'analytics' }"><span>▦</span> 统计分析</RouterLink>
      <RouterLink :to="{ name: 'budgets' }" class="nav-item" :class="{ active: route.name === 'budgets' }"><span>◎</span> 预算管理</RouterLink>
      <div class="side-label second">管理</div>
      <RouterLink :to="{ name: 'accounts' }" class="nav-item" :class="{ active: route.name === 'accounts' }"><span>▤</span> 账户管理</RouterLink>
      <RouterLink :to="{ name: 'transfers' }" class="nav-item" :class="{ active: route.name === 'transfers' }"><span>⇄</span> 账户转账</RouterLink>
      <RouterLink :to="{ name: 'categories' }" class="nav-item" :class="{ active: route.name === 'categories' }"><span>⌘</span> 分类管理</RouterLink>
      <div class="sidebar-bottom"><div class="avatar">M</div><div><strong>我的账本</strong><small>个人空间</small></div><MoreHorizontal :size="18" /></div>
    </aside>

    <section class="main-area">
      <header class="topbar"><div class="breadcrumb">工作台 <span>/</span> {{ currentPageTitle }}</div><div class="top-actions"><button class="icon-btn"><Search :size="18" /></button><button class="date-btn"><CalendarDays :size="16" /> {{ monthLabel }}</button><span class="user-email">{{ userEmail }}</span><button class="icon-btn" title="退出登录" @click="logout"><LogOut :size="17" /></button></div></header>
      <div class="content">
        <template v-if="route.name === 'dashboard'">
        <div class="welcome-row"><div><div class="eyebrow">YOUR FINANCIAL OVERVIEW</div><h1>早上好，今天也要好好记账 <span>✦</span></h1><p>每一笔记录，都是更了解自己的开始。</p></div><button class="primary-btn" @click="openCreate"><Plus :size="18" /> 记一笔</button></div>
        <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>

        <div class="summary-grid">
          <article class="summary-card balance-card"><div class="card-top"><span>本月结余</span><span class="card-icon"><Wallet :size="18" /></span></div><div class="money">¥ {{ formatMoney(balanceMinor) }}</div><div class="card-foot"><span class="positive"><TrendingUp :size="14" /> 收入 - 支出</span><span>本月累计</span></div><div class="balance-decoration"></div></article>
          <article class="summary-card"><div class="card-top"><span>本月收入</span><span class="card-icon income"><TrendingUp :size="18" /></span></div><div class="money">¥ {{ formatMoney(totalIncomeMinor) }}</div><div class="card-foot">来自 {{ monthEntries.filter(item => item.type === 'income').length }} 笔收入</div></article>
          <article class="summary-card"><div class="card-top"><span>本月支出</span><span class="card-icon expense"><TrendingDown :size="18" /></span></div><div class="money">¥ {{ formatMoney(totalExpenseMinor) }}</div><div class="card-foot">共 {{ monthEntries.filter(item => item.type === 'expense').length }} 笔消费记录</div></article>
          <article class="summary-card"><div class="card-top"><span>日均支出</span><span class="card-icon daily"><CalendarDays :size="18" /></span></div><div class="money">¥ {{ formatMoney(dailyExpenseMinor) }}</div><div class="card-foot">本月已过去 {{ today.getDate() }} 天</div></article>
        </div>

        <div class="dashboard-grid">
          <section class="panel trend-panel"><div class="panel-heading"><div><h2>收支趋势</h2><p>本月每日收支变化</p></div><button class="select-btn">本月 <span>⌄</span></button></div><div class="chart-legend"><span><i class="legend-income"></i>收入</span><span><i class="legend-expense"></i>支出</span></div><div class="chart"><div class="y-labels"><span>¥ 1,200</span><span>¥ 900</span><span>¥ 600</span><span>¥ 300</span><span>¥ 0</span></div><div class="chart-area"><div class="grid-line one"></div><div class="grid-line two"></div><div class="grid-line three"></div><div class="grid-line four"></div><svg viewBox="0 0 600 190" preserveAspectRatio="none" class="chart-svg"><defs><linearGradient id="incomeFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#49b99b" stop-opacity=".18"/><stop offset="100%" stop-color="#49b99b" stop-opacity="0"/></linearGradient></defs><path d="M0 135 C35 128 42 95 80 105 S125 145 160 92 S215 112 240 70 S285 94 320 83 S365 35 400 58 S450 92 480 48 S540 70 600 20 L600 190 L0 190Z" fill="url(#incomeFill)"/><path d="M0 135 C35 128 42 95 80 105 S125 145 160 92 S215 112 240 70 S285 94 320 83 S365 35 400 58 S450 92 480 48 S540 70 600 20" fill="none" stroke="#49b99b" stroke-width="3" stroke-linecap="round"/><path d="M0 165 C35 158 55 145 80 155 S125 132 160 150 S205 135 240 142 S285 120 320 145 S365 110 400 128 S450 135 480 112 S540 130 600 105" fill="none" stroke="#f0a36d" stroke-width="3" stroke-linecap="round" stroke-dasharray="5 5"/></svg><div class="x-labels"><span>01日</span><span>07日</span><span>14日</span><span>21日</span><span>30日</span></div></div></div></section>
          <section class="panel category-panel"><div class="panel-heading"><div><h2>支出分类</h2><p>了解钱都花在哪里</p></div><button class="more-link">查看全部 <ArrowUpRight :size="14" /></button></div><div class="donut-wrap"><div class="donut"><div class="donut-center"><strong>¥{{ formatMoney(totalExpenseMinor) }}</strong><small>总支出</small></div></div></div><div class="category-list"><div v-for="category in [...new Set(monthEntries.filter(item => item.type === 'expense').map(item => item.category))]" :key="category"><i class="cat-dot food"></i><span>{{ category }}</span><strong>¥{{ formatMoney(monthEntries.filter(item => item.type === 'expense' && item.category === category).reduce((sum, item) => sum + item.amountMinor, 0)) }}</strong><small>{{ totalExpenseMinor ? (monthEntries.filter(item => item.type === 'expense' && item.category === category).reduce((sum, item) => sum + item.amountMinor, 0) / totalExpenseMinor * 100).toFixed(1) : '0.0' }}%</small></div></div></section>
        </div>

        <section class="panel transactions"><div class="panel-heading"><div><h2>最近账单</h2><p>记录生活中的每一笔收支</p></div><button class="more-link">全部账单 <ArrowUpRight :size="14" /></button></div><div class="table-head"><span>账单信息</span><span>分类 / 账户</span><span>时间</span><span class="align-right">金额 / 操作</span></div><div v-for="item in entries" :key="item.id" class="transaction-row"><div class="transaction-title"><span class="transaction-icon" :class="item.color"><component :is="iconMap[item.iconKey]" :size="17" /></span><strong>{{ item.title }}</strong></div><span class="muted category-account-cell">{{ item.category }}<small>{{ item.account }}</small></span><span class="muted">{{ item.time }}</span><div class="row-actions"><strong class="amount" :class="{ positive: item.type === 'income' }">{{ item.type === 'income' ? '+' : '-' }}¥{{ formatMoney(item.amountMinor) }}</strong><button class="row-action" title="编辑账单" @click="openEdit(item)"><Pencil :size="14" /></button><button class="row-action danger" title="删除账单" @click="deleteEntry(item.id)"><Trash2 :size="14" /></button></div></div><div v-if="entries.length === 0" class="empty-state">还没有账单，点击右上角「记一笔」开始记录。</div></section>
        <div class="ai-tip"><div class="ai-icon"><Sparkles :size="19" /></div><div><strong>试试 AI 智能记账</strong><p>输入「午餐花了 35 元」，AI 帮你自动整理账单信息。</p></div><button @click="openCreate">立即体验 <ArrowUpRight :size="15" /></button></div>
        <footer>MemoLedger <span>·</span> 让每一笔收支都清晰可见</footer>
        </template>

        <template v-else-if="route.name === 'entries'">
          <div class="page-heading"><div><div class="eyebrow">TRANSACTION HISTORY</div><h1>账单明细</h1><p>查看和管理你的全部收入与支出记录。</p></div><button class="primary-btn" @click="openCreate"><Plus :size="18" /> 记一笔</button></div>
          <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>
          <section class="panel transactions entries-panel">
            <div class="entries-summary"><span>显示 {{ filteredEntries.length }} / 共 {{ entries.length }} 笔记录</span><strong>本月支出 ¥{{ formatMoney(totalExpenseMinor) }}</strong></div>
            <div class="entries-filters">
              <label class="entry-search"><Search :size="16" /><input v-model="entryKeyword" type="search" placeholder="搜索账单内容或分类" /></label>
              <select v-model="entryTypeFilter" aria-label="收支类型"><option value="all">全部收支</option><option value="expense">仅支出</option><option value="income">仅收入</option></select>
              <select v-model="entryCategoryFilter" aria-label="账单分类"><option value="all">全部分类</option><option v-for="item in entryCategories" :key="item" :value="item">{{ item }}</option></select>
              <button v-if="entryKeyword || entryTypeFilter !== 'all' || entryCategoryFilter !== 'all'" class="clear-filters" @click="entryKeyword = ''; entryTypeFilter = 'all'; entryCategoryFilter = 'all'">清空筛选</button>
            </div>
            <div class="table-head"><span>账单信息</span><span>分类 / 账户</span><span>时间</span><span class="align-right">金额 / 操作</span></div>
            <div v-for="item in filteredEntries" :key="item.id" class="transaction-row"><div class="transaction-title"><span class="transaction-icon" :class="item.color"><component :is="iconMap[item.iconKey]" :size="17" /></span><strong>{{ item.title }}</strong></div><span class="muted category-account-cell">{{ item.category }}<small>{{ item.account }}</small></span><span class="muted">{{ item.time }}</span><div class="row-actions"><strong class="amount" :class="{ positive: item.type === 'income' }">{{ item.type === 'income' ? '+' : '-' }}¥{{ formatMoney(item.amountMinor) }}</strong><button class="row-action" title="编辑账单" @click="openEdit(item)"><Pencil :size="14" /></button><button class="row-action danger" title="删除账单" @click="deleteEntry(item.id)"><Trash2 :size="14" /></button></div></div>
            <div v-if="filteredEntries.length === 0" class="empty-state">{{ entries.length === 0 ? '还没有账单，点击右上角「记一笔」开始记录。' : '没有找到符合条件的账单，试试调整筛选条件。' }}</div>
          </section>
        </template>

        <template v-else-if="route.name === 'analytics'">
          <div class="page-heading"><div><div class="eyebrow">FINANCIAL INSIGHTS</div><h1>统计分析</h1><p>从真实账单中了解每月收支和消费结构。</p></div><select v-model="analyticsMonth" class="analytics-month-select" aria-label="统计月份"><option v-for="option in analyticsMonthOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select></div>
          <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>
          <div class="summary-grid analytics-summary">
            <article class="summary-card"><div class="card-top"><span>本月收入</span><span class="card-icon income"><TrendingUp :size="18" /></span></div><div class="money">¥ {{ formatMoney(analyticsIncomeMinor) }}</div><div class="card-foot">{{ analyticsEntries.filter(item => item.type === 'income').length }} 笔收入</div></article>
            <article class="summary-card"><div class="card-top"><span>本月支出</span><span class="card-icon expense"><TrendingDown :size="18" /></span></div><div class="money">¥ {{ formatMoney(analyticsExpenseMinor) }}</div><div class="card-foot">{{ analyticsEntries.filter(item => item.type === 'expense').length }} 笔支出</div></article>
            <article class="summary-card balance-card"><div class="card-top"><span>本月结余</span><span class="card-icon"><Wallet :size="18" /></span></div><div class="money">¥ {{ formatMoney(analyticsBalanceMinor) }}</div><div class="card-foot">收入减去支出</div></article>
            <article class="summary-card"><div class="card-top"><span>记账笔数</span><span class="card-icon daily"><CalendarDays :size="18" /></span></div><div class="money">{{ analyticsEntries.length }} <span class="decimal">笔</span></div><div class="card-foot">所选月份的全部记录</div></article>
          </div>
          <div class="analytics-grid">
            <section class="panel analytics-trend-panel"><div class="panel-heading"><div><h2>近 6 个月收支趋势</h2><p>以所选月份为结束月份</p></div><div class="chart-legend"><span><i class="legend-income"></i>收入</span><span><i class="legend-expense"></i>支出</span></div></div>
              <div class="analytics-bars"><div v-for="item in analyticsTrend" :key="item.key" class="analytics-bar-group"><div class="analytics-bar-pair"><div class="analytics-bar income-bar" :style="{ height: `${Math.max(item.income / analyticsTrendMax * 100, item.income ? 3 : 0)}%` }" :title="`收入 ¥${formatMoney(item.income)}`"></div><div class="analytics-bar expense-bar" :style="{ height: `${Math.max(item.expense / analyticsTrendMax * 100, item.expense ? 3 : 0)}%` }" :title="`支出 ¥${formatMoney(item.expense)}`"></div></div><span>{{ item.label }}</span></div></div>
              <div v-if="!analyticsTrend.some(item => item.income || item.expense)" class="empty-state">暂无趋势数据，新增几笔账单后就能看到变化。</div>
            </section>
            <section class="panel analytics-category-panel"><div class="panel-heading"><div><h2>支出分类排行</h2><p>所选月份的支出构成</p></div></div>
              <div v-if="analyticsCategoryTotals.length" class="analytics-category-list"><div v-for="(item, index) in analyticsCategoryTotals" :key="item.name" class="analytics-category-item"><div class="analytics-category-label"><strong>{{ index + 1 }}. {{ item.name }}</strong><span>¥{{ formatMoney(item.amountMinor) }} · {{ item.percent.toFixed(1) }}%</span></div><div class="category-track"><div class="category-fill" :style="{ width: `${item.percent}%` }"></div></div></div></div>
              <div v-else class="empty-state">这个月还没有支出记录。</div>
            </section>
          </div>
          <section class="panel analytics-detail-panel"><div class="panel-heading"><div><h2>本月收支明细</h2><p>{{ analyticsMonth }} · 共 {{ analyticsEntries.length }} 笔</p></div><RouterLink :to="{ name: 'entries' }" class="more-link">查看全部账单 <ArrowUpRight :size="14" /></RouterLink></div>
            <div v-for="item in analyticsEntries.slice(0, 8)" :key="item.id" class="analytics-detail-row"><span>{{ item.title }}</span><span class="muted">{{ item.category }}</span><strong :class="item.type === 'income' ? 'positive' : 'amount'">{{ item.type === 'income' ? '+' : '-' }}¥{{ formatMoney(item.amountMinor) }}</strong></div>
            <div v-if="!analyticsEntries.length" class="empty-state">所选月份暂无账单记录。</div>
          </section>
        </template>

        <template v-else-if="route.name === 'budgets'">
          <div class="page-heading"><div><div class="eyebrow">SPENDING PLAN</div><h1>预算管理</h1><p>为每个月设置总预算或分类预算，及时掌握消费进度。</p></div><select v-model="budgetMonth" class="analytics-month-select" aria-label="预算月份" @change="loadBudgets"><option v-for="option in budgetMonthOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select></div>
          <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>
          <div class="summary-grid budget-summary">
            <article class="summary-card balance-card"><div class="card-top"><span>本月预算</span><span class="card-icon"><Wallet :size="18" /></span></div><div class="money">¥ {{ formatMoney(budgetTotalMinor) }}</div><div class="card-foot">{{ overallBudget ? '月度总预算' : '分类预算合计' }}</div></article>
            <article class="summary-card"><div class="card-top"><span>已使用</span><span class="card-icon expense"><TrendingDown :size="18" /></span></div><div class="money">¥ {{ formatMoney(budgetSpentMinor) }}</div><div class="card-foot">{{ budgetPercent.toFixed(1) }}% 已使用</div></article>
            <article class="summary-card"><div class="card-top"><span>{{ budgetRemainingMinor >= 0 ? '剩余预算' : '超出预算' }}</span><span class="card-icon income"><TrendingUp :size="18" /></span></div><div class="money">¥ {{ formatMoney(Math.abs(budgetRemainingMinor)) }}</div><div class="card-foot">{{ budgetRemainingMinor >= 0 ? '可继续支出' : '请留意控制支出' }}</div></article>
            <article class="summary-card"><div class="card-top"><span>预算项目</span><span class="card-icon daily"><CalendarDays :size="18" /></span></div><div class="money">{{ budgets.length }} <span class="decimal">项</span></div><div class="card-foot">总预算及分类预算</div></article>
          </div>
          <section class="panel budget-overview"><div class="panel-heading"><div><h2>整体预算进度</h2><p>{{ budgetMonth }} · 按当月实际支出计算</p></div><strong class="budget-percent" :class="{ 'budget-over': budgetRemainingMinor < 0 }">{{ budgetPercent.toFixed(1) }}%</strong></div>
            <div class="budget-track"><div class="budget-fill" :class="{ 'budget-fill-over': budgetRemainingMinor < 0 }" :style="{ width: `${budgetPercent}%` }"></div></div>
            <div class="budget-track-label"><span>已支出 ¥{{ formatMoney(budgetSpentMinor) }}</span><span>预算 ¥{{ formatMoney(budgetTotalMinor) }}</span></div>
            <div v-if="!budgets.length" class="empty-state">还没有设置预算。先添加一项月度总预算，或为常用支出分类设置预算。</div>
            <div v-else-if="budgetRemainingMinor < 0" class="budget-warning">本月支出已超过预算 ¥{{ formatMoney(Math.abs(budgetRemainingMinor)) }}，建议检查消费情况。</div>
          </section>
          <div class="budget-layout">
            <section class="panel"><div class="panel-heading"><div><h2>预算项目</h2><p>实际支出随账单自动更新</p></div></div>
              <div v-if="budgetLoading" class="empty-state">正在加载预算…</div>
              <div v-else-if="!budgets.length" class="empty-state">暂无预算项目</div>
              <div v-for="item in budgets" :key="item.id" class="budget-item"><div class="budget-item-heading"><div><strong>{{ item.category || '月度总预算' }}</strong><small>预算 ¥{{ formatMoney(item.amountMinor) }} · 已用 ¥{{ formatMoney(item.spentMinor) }}</small></div><button class="row-action danger" title="删除预算" @click="deleteBudget(item.id)"><Trash2 :size="14" /></button></div><div class="budget-track"><div class="budget-fill" :class="{ 'budget-fill-over': item.spentMinor > item.amountMinor }" :style="{ width: `${Math.min(100, item.spentMinor / item.amountMinor * 100)}%` }"></div></div><div class="budget-track-label"><span>{{ (item.spentMinor / item.amountMinor * 100).toFixed(1) }}% 已使用</span><span :class="{ 'budget-over': item.spentMinor > item.amountMinor }">{{ item.spentMinor > item.amountMinor ? `超出 ¥${formatMoney(item.spentMinor - item.amountMinor)}` : `剩余 ¥${formatMoney(item.amountMinor - item.spentMinor)}` }}</span></div></div>
            </section>
            <section class="panel budget-form-panel"><div class="panel-heading"><div><h2>设置预算</h2><p>同一月份、同一分类再次保存会更新原预算</p></div></div><form class="budget-form" @submit.prevent="saveBudget"><label>预算类型<select v-model="budgetCategoryId"><option value="">月度总预算</option><option v-for="item in expenseCategories" :key="item.id" :value="item.id">{{ item.name }}</option></select></label><label>预算金额（元）<input v-model="budgetAmount" type="number" min="0.01" step="0.01" required placeholder="例如：3000.00" /></label><button class="primary-btn submit-btn" type="submit" :disabled="budgetSaving">{{ budgetSaving ? '保存中…' : '保存预算' }}</button></form><p class="budget-hint">分类预算通过分类 ID 关联；月度总预算统计所有支出。两者可同时设置。</p></section>
          </div>
        </template>

        <template v-else-if="route.name === 'accounts'">
          <div class="page-heading"><div><div class="eyebrow">ACCOUNT MANAGEMENT</div><h1>账户管理</h1><p>管理现金、银行卡和电子钱包，查看各账户当前余额。</p></div></div>
          <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>
          <div class="summary-grid account-summary">
            <article class="summary-card balance-card"><div class="card-top"><span>启用账户总余额</span><span class="card-icon"><Wallet :size="18" /></span></div><div class="money">¥ {{ formatMoney(totalAccountBalanceMinor) }}</div><div class="card-foot">期初 + 收入 - 支出 + 转入 - 转出</div></article>
            <article class="summary-card"><div class="card-top"><span>启用账户</span><span class="card-icon income"><Wallet :size="18" /></span></div><div class="money">{{ activeAccounts.length }} <span class="decimal">个</span></div><div class="card-foot">可用于新增账单</div></article>
            <article class="summary-card"><div class="card-top"><span>已归档账户</span><span class="card-icon daily"><CalendarDays :size="18" /></span></div><div class="money">{{ accounts.filter(item => item.isArchived).length }} <span class="decimal">个</span></div><div class="card-foot">保留历史账单关联</div></article>
            <article class="summary-card"><div class="card-top"><span>账户关联账单</span><span class="card-icon expense"><TrendingDown :size="18" /></span></div><div class="money">{{ accounts.reduce((sum, item) => sum + item.entryCount, 0) }} <span class="decimal">笔</span></div><div class="card-foot">包含已归档账户</div></article>
          </div>
          <p class="budget-hint account-migration-note">旧账单在过去没有记录资金来源，本次已统一关联到「默认账户」。如需准确显示该账户余额，请编辑账户并填写迁移前的实际期初余额。账户间转账不会计入收入或支出。</p>
          <div class="account-management-layout">
            <section class="panel account-editor"><div class="panel-heading"><div><h2>{{ editingAccountId ? '编辑账户' : '新增账户' }}</h2><p>期初余额是开始使用 MemoLedger 时该账户已有的金额。</p></div></div>
              <form class="budget-form" @submit.prevent="saveAccount">
                <label>账户名称<input v-model="accountName" maxlength="40" required placeholder="例如：招商银行卡" /></label>
                <label>账户类型<select v-model="accountType"><option value="cash">现金</option><option value="bank">银行卡</option><option value="e_wallet">电子钱包</option><option value="other">其他</option></select></label>
                <label>期初余额（元）<input v-model="accountOpeningBalance" type="number" min="0" step="0.01" required placeholder="0.00" /></label>
                <button class="primary-btn submit-btn" type="submit" :disabled="accountSaving">{{ accountSaving ? '保存中…' : editingAccountId ? '保存修改' : '新增账户' }}</button>
                <button v-if="editingAccountId" class="category-cancel" type="button" @click="resetAccountForm">取消编辑</button>
              </form>
            </section>
            <section class="panel account-list-panel"><div class="panel-heading"><div><h2>我的账户</h2><p>{{ accounts.length }} 个账户 · 余额根据账单和转账自动计算</p></div></div>
              <div v-if="accountLoading" class="empty-state">正在加载账户…</div>
              <div v-else-if="!accounts.length" class="empty-state">还没有账户，请先创建一个账户。</div>
              <div v-else>
                <div v-for="item in accounts" :key="item.id" class="managed-account" :class="{ archived: item.isArchived }">
                  <div class="account-identity"><span class="account-icon"><Wallet :size="17" /></span><div><strong>{{ item.name }}</strong><small>{{ accountTypeLabel(item.type) }} · {{ item.entryCount }} 笔账单{{ item.isArchived ? ' · 已归档' : '' }}</small></div></div>
                  <div class="account-balance"><strong>¥{{ formatMoney(item.balanceMinor) }}</strong><small>期初 ¥{{ formatMoney(item.openingBalanceMinor) }}</small></div>
                  <div class="row-actions"><button class="row-action" title="编辑账户" @click="editAccount(item)"><Pencil :size="14" /></button><button class="row-action" :title="item.isArchived ? '恢复启用' : '归档账户'" @click="toggleAccountArchive(item)"><MoreHorizontal :size="14" /></button><button class="row-action danger" title="删除账户" @click="deleteAccount(item)"><Trash2 :size="14" /></button></div>
                </div>
              </div>
              <p class="budget-hint">已关联账单的账户不能删除，但可以归档。归档后仍保留历史记录，且不能再用于新账单。</p>
            </section>
          </div>
        </template>

        <template v-else-if="route.name === 'transfers'">
          <div class="page-heading"><div><div class="eyebrow">ACCOUNT TRANSFERS</div><h1>账户转账</h1><p>在自己的不同资金账户之间划转，不会计入收入或支出。</p></div></div>
          <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>
          <div class="transfer-layout">
            <section class="panel transfer-editor">
              <div class="panel-heading"><div><h2>发起转账</h2><p>转出账户余额必须足够，转账成功后会同步更新双方余额。</p></div></div>
              <form class="budget-form" @submit.prevent="saveTransfer">
                <label>转出账户<select v-model="transferFromAccountId" required><option value="" disabled>选择资金来源</option><option v-for="item in activeAccounts" :key="item.id" :value="item.id">{{ item.name }} · ¥{{ formatMoney(item.balanceMinor) }}</option></select></label>
                <label>转入账户<select v-model="transferToAccountId" required><option value="" disabled>选择资金去向</option><option v-for="item in activeAccounts.filter(account => account.id !== transferFromAccountId)" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
                <label>转账金额（元）<input v-model="transferAmount" type="number" min="0.01" step="0.01" required placeholder="例如：500.00" /></label>
                <label>转账时间<input v-model="transferOccurredAt" type="datetime-local" required /></label>
                <label>备注（选填）<input v-model="transferNote" maxlength="200" placeholder="例如：银行卡充值到支付宝" /></label>
                <button class="primary-btn submit-btn" type="submit" :disabled="transferSaving || activeAccounts.length < 2">{{ transferSaving ? '转账中…' : '确认转账' }}</button>
              </form>
              <p class="budget-hint">转账只改变资金所在账户，不会产生收入、支出或影响分类预算。若转账记录有误，可以在右侧撤销。</p>
            </section>
            <section class="panel transfer-list-panel">
              <div class="panel-heading"><div><h2>转账记录</h2><p>最近 200 笔转账记录</p></div></div>
              <div v-if="transferLoading" class="empty-state">正在加载转账记录…</div>
              <div v-else-if="!transfers.length" class="empty-state">暂无转账记录。创建第一笔账户转账后，会显示在这里。</div>
              <div v-else class="transfer-list">
                <div v-for="item in transfers" :key="item.id" class="transfer-row">
                  <div class="transfer-symbol">⇄</div>
                  <div class="transfer-description"><strong>{{ item.fromAccount }} <span>→</span> {{ item.toAccount }}</strong><small>{{ item.note || '账户资金划转' }} · {{ new Date(item.occurredAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) }}</small></div>
                  <div class="transfer-value"><strong>¥{{ formatMoney(item.amountMinor) }}</strong><button class="row-action danger" title="撤销转账" @click="deleteTransfer(item)"><Trash2 :size="14" /></button></div>
                </div>
              </div>
            </section>
          </div>
        </template>

        <template v-else-if="route.name === 'categories'">
          <div class="page-heading"><div><div class="eyebrow">CATEGORY MANAGEMENT</div><h1>分类管理</h1><p>统一管理收入和支出分类，账单与分类预算共用这套分类数据。</p></div></div>
          <p v-if="pageError" class="form-error page-error">{{ pageError }}</p>
          <div class="category-management-layout">
            <section class="panel category-editor"><div class="panel-heading"><div><h2>{{ editingCategoryId ? '编辑分类' : '新增分类' }}</h2><p>分类名称修改后，历史账单和预算会自动显示新名称。</p></div></div>
              <form class="budget-form" @submit.prevent="saveCategory">
                <label>分类名称<input v-model="categoryName" maxlength="40" required placeholder="例如：住房缴费" /></label>
                <label v-if="!editingCategoryId">分类类型<select v-model="categoryType"><option value="expense">支出分类</option><option value="income">收入分类</option></select></label>
                <button class="primary-btn submit-btn" type="submit" :disabled="categorySaving">{{ categorySaving ? '保存中…' : editingCategoryId ? '保存修改' : '新增分类' }}</button>
                <button v-if="editingCategoryId" class="category-cancel" type="button" @click="resetCategoryForm">取消编辑</button>
              </form>
            </section>
            <section class="panel category-manager-list"><div class="panel-heading"><div><h2>已有分类</h2><p>{{ categories.length }} 个分类 · 按收支类型管理</p></div></div>
              <div v-if="categoryLoading" class="empty-state">正在加载分类…</div>
              <div v-else>
                <div class="category-group"><h3>支出分类 <span>{{ expenseCategories.length }}</span></h3>
                  <div v-for="item in expenseCategories" :key="item.id" class="managed-category"><div><strong>{{ item.name }}</strong><small>用于支出账单和分类预算</small></div><div class="row-actions"><button class="row-action" title="编辑分类" @click="editCategory(item)"><Pencil :size="14" /></button><button class="row-action danger" title="删除分类" @click="deleteCategory(item)"><Trash2 :size="14" /></button></div></div>
                </div>
                <div class="category-group"><h3>收入分类 <span>{{ incomeCategories.length }}</span></h3>
                  <div v-for="item in incomeCategories" :key="item.id" class="managed-category"><div><strong>{{ item.name }}</strong><small>用于收入账单</small></div><div class="row-actions"><button class="row-action" title="编辑分类" @click="editCategory(item)"><Pencil :size="14" /></button><button class="row-action danger" title="删除分类" @click="deleteCategory(item)"><Trash2 :size="14" /></button></div></div>
                </div>
              </div>
            </section>
          </div>
        </template>

        <template v-else>
          <section class="coming-soon panel"><div class="coming-icon"><Sparkles :size="24" /></div><div class="eyebrow">COMING SOON</div><h1>{{ currentPageTitle }}</h1><p>这个模块正在规划中，后续会逐步开放。你的账单数据已经安全保存在云端。</p><RouterLink :to="{ name: 'dashboard' }" class="back-link">返回总览</RouterLink></section>
        </template>
      </div>
    </section>

    <div v-if="showAdd" class="modal-backdrop" @click.self="showAdd = false"><form class="add-modal" @submit.prevent="saveEntry"><div class="modal-title"><div><h2>{{ editingId ? '编辑账单' : '记一笔' }}</h2><p>账单将安全保存到你的云端账本。</p></div><button type="button" class="close-btn" @click="showAdd = false">×</button></div><label>收支类型<select v-model="entryType" @change="onEntryTypeChange"><option value="expense">支出</option><option value="income">收入</option></select></label><label>账单内容<input v-model="note" autofocus maxlength="200" required placeholder="例如：午餐、打车、工资" /></label><label>分类<select v-model="entryCategoryId" required><option v-for="item in (entryType === 'expense' ? expenseCategories : incomeCategories)" :key="item.id" :value="item.id">{{ item.name }}</option></select></label><label>资金账户<select v-model="entryAccountId" required><option v-for="item in entryAccountOptions" :key="item.id" :value="item.id">{{ item.name }}{{ item.isArchived ? '（已归档，仅保留原账单）' : '' }}</option></select></label><label>金额（元）<input v-model="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" /></label><p v-if="pageError" class="form-error">{{ pageError }}</p><button class="primary-btn submit-btn" type="submit" :disabled="saving || !activeAccounts.length">{{ saving ? '保存中…' : '保存账单' }}</button><p v-if="!activeAccounts.length" class="form-error">没有可用账户，请先到「账户管理」创建或启用账户。</p></form></div>
  </main>
</template>
