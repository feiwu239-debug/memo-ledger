<script setup lang="ts">
import { ref } from 'vue'
import { Wallet, TrendingDown, TrendingUp, Plus, Search, CalendarDays, Sparkles, ArrowUpRight, Coffee, Car, ShoppingBag, Utensils, MoreHorizontal } from 'lucide-vue-next'

const monthLabel = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' }).format(new Date())
const entries = ref([
  { id: 1, title: '午餐 · 兰州拉面', category: '餐饮美食', time: '今天 12:30', amount: -28, icon: Utensils, color: 'orange' },
  { id: 2, title: '地铁出行', category: '交通出行', time: '今天 08:42', amount: -6, icon: Car, color: 'blue' },
  { id: 3, title: '星巴克咖啡', category: '餐饮美食', time: '昨天 15:20', amount: -32, icon: Coffee, color: 'green' },
  { id: 4, title: '超市日用品', category: '生活购物', time: '昨天 18:06', amount: -86.5, icon: ShoppingBag, color: 'purple' },
])
const showAdd = ref(false)
const note = ref('')
const amount = ref('')
function addExpense() {
  const value = Number(amount.value)
  if (!Number.isFinite(value) || value <= 0 || !note.value.trim()) return
  entries.value.unshift({ id: Date.now(), title: note.value.trim(), category: '其他支出', time: '刚刚', amount: -value, icon: MoreHorizontal, color: 'blue' })
  amount.value = ''; note.value = ''; showAdd.value = false
}
</script>

<template>
  <main class="app-shell">
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark"><Wallet :size="21" /></div><span>Memo<span class="brand-light">Ledger</span></span></div>
      <div class="side-label">工作台</div>
      <a class="nav-item active"><span class="nav-dot">◈</span> 总览</a>
      <a class="nav-item"><span>↕</span> 账单明细</a>
      <a class="nav-item"><span>▦</span> 统计分析</a>
      <a class="nav-item"><span>◎</span> 预算管理</a>
      <div class="side-label second">管理</div>
      <a class="nav-item"><span>▤</span> 账户管理</a>
      <a class="nav-item"><span>⌘</span> 分类管理</a>
      <div class="sidebar-bottom"><div class="avatar">M</div><div><strong>我的账本</strong><small>个人空间</small></div><MoreHorizontal :size="18" /></div>
    </aside>

    <section class="main-area">
      <header class="topbar"><div class="breadcrumb">工作台 <span>/</span> 总览</div><div class="top-actions"><button class="icon-btn"><Search :size="18" /></button><button class="date-btn"><CalendarDays :size="16" /> {{ monthLabel }}</button><div class="avatar small">M</div></div></header>
      <div class="content">
        <div class="welcome-row"><div><div class="eyebrow">YOUR FINANCIAL OVERVIEW</div><h1>早上好，今天也要好好记账 <span>✦</span></h1><p>每一笔记录，都是更了解自己的开始。</p></div><button class="primary-btn" @click="showAdd = true"><Plus :size="18" /> 记一笔</button></div>

        <div class="summary-grid">
          <article class="summary-card balance-card"><div class="card-top"><span>本月结余</span><span class="card-icon"><Wallet :size="18" /></span></div><div class="money">¥ 8,562<span class="decimal">.50</span></div><div class="card-foot"><span class="positive"><TrendingUp :size="14" /> 12.8%</span><span>较上月</span></div><div class="balance-decoration"></div></article>
          <article class="summary-card"><div class="card-top"><span>本月收入</span><span class="card-icon income"><TrendingUp :size="18" /></span></div><div class="money">¥ 12,000<span class="decimal">.00</span></div><div class="card-foot">来自 2 笔收入</div></article>
          <article class="summary-card"><div class="card-top"><span>本月支出</span><span class="card-icon expense"><TrendingDown :size="18" /></span></div><div class="money">¥ 3,437<span class="decimal">.50</span></div><div class="card-foot">共 {entries.length} 笔消费记录</div></article>
          <article class="summary-card"><div class="card-top"><span>日均支出</span><span class="card-icon daily"><CalendarDays :size="18" /></span></div><div class="money">¥ 114<span class="decimal">.58</span></div><div class="card-foot">本月已过去 30 天</div></article>
        </div>

        <div class="dashboard-grid">
          <section class="panel trend-panel"><div class="panel-heading"><div><h2>收支趋势</h2><p>本月每日收支变化</p></div><button class="select-btn">本月 <span>⌄</span></button></div><div class="chart-legend"><span><i class="legend-income"></i>收入</span><span><i class="legend-expense"></i>支出</span></div><div class="chart"><div class="y-labels"><span>¥ 1,200</span><span>¥ 900</span><span>¥ 600</span><span>¥ 300</span><span>¥ 0</span></div><div class="chart-area"><div class="grid-line one"></div><div class="grid-line two"></div><div class="grid-line three"></div><div class="grid-line four"></div><svg viewBox="0 0 600 190" preserveAspectRatio="none" class="chart-svg"><defs><linearGradient id="incomeFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#49b99b" stop-opacity=".18"/><stop offset="100%" stop-color="#49b99b" stop-opacity="0"/></linearGradient></defs><path d="M0 135 C35 128 42 95 80 105 S125 145 160 92 S215 112 240 70 S285 94 320 83 S365 35 400 58 S450 92 480 48 S540 70 600 20 L600 190 L0 190Z" fill="url(#incomeFill)"/><path d="M0 135 C35 128 42 95 80 105 S125 145 160 92 S215 112 240 70 S285 94 320 83 S365 35 400 58 S450 92 480 48 S540 70 600 20" fill="none" stroke="#49b99b" stroke-width="3" stroke-linecap="round"/><path d="M0 165 C35 158 55 145 80 155 S125 132 160 150 S205 135 240 142 S285 120 320 145 S365 110 400 128 S450 135 480 112 S540 130 600 105" fill="none" stroke="#f0a36d" stroke-width="3" stroke-linecap="round" stroke-dasharray="5 5"/></svg><div class="x-labels"><span>01日</span><span>07日</span><span>14日</span><span>21日</span><span>30日</span></div></div></div></section>
          <section class="panel category-panel"><div class="panel-heading"><div><h2>支出分类</h2><p>了解钱都花在哪里</p></div><button class="more-link">查看全部 <ArrowUpRight :size="14" /></button></div><div class="donut-wrap"><div class="donut"><div class="donut-center"><strong>¥3,437</strong><small>总支出</small></div></div></div><div class="category-list"><div><i class="cat-dot food"></i><span>餐饮美食</span><strong>¥1,280</strong><small>37.2%</small></div><div><i class="cat-dot shopping"></i><span>生活购物</span><strong>¥960</strong><small>27.9%</small></div><div><i class="cat-dot transport"></i><span>交通出行</span><strong>¥620</strong><small>18.0%</small></div><div><i class="cat-dot other"></i><span>其他支出</span><strong>¥577</strong><small>16.9%</small></div></div></section>
        </div>

        <section class="panel transactions"><div class="panel-heading"><div><h2>最近账单</h2><p>记录生活中的每一笔收支</p></div><button class="more-link">全部账单 <ArrowUpRight :size="14" /></button></div><div class="table-head"><span>账单信息</span><span>分类</span><span>时间</span><span class="align-right">金额</span></div><div v-for="item in entries" :key="item.id" class="transaction-row"><div class="transaction-title"><span class="transaction-icon" :class="item.color"><component :is="item.icon" :size="17" /></span><strong>{{ item.title }}</strong></div><span class="muted">{{ item.category }}</span><span class="muted">{{ item.time }}</span><strong class="amount">-¥{{ Math.abs(item.amount).toFixed(2) }}</strong></div></section>
        <div class="ai-tip"><div class="ai-icon"><Sparkles :size="19" /></div><div><strong>试试 AI 智能记账</strong><p>输入「午餐花了 35 元」，AI 帮你自动整理账单信息。</p></div><button @click="showAdd = true">立即体验 <ArrowUpRight :size="15" /></button></div>
        <footer>MemoLedger <span>·</span> 让每一笔收支都清晰可见</footer>
      </div>
    </section>

    <div v-if="showAdd" class="modal-backdrop" @click.self="showAdd = false"><form class="add-modal" @submit.prevent="addExpense"><div class="modal-title"><div><h2>记一笔支出</h2><p>先记下来，AI 助手稍后就能帮你整理。</p></div><button type="button" class="close-btn" @click="showAdd = false">×</button></div><label>消费内容<input v-model="note" autofocus placeholder="例如：午餐、打车、买咖啡" /></label><label>金额（元）<input v-model="amount" type="number" min="0.01" step="0.01" placeholder="0.00" /></label><button class="primary-btn submit-btn" type="submit">保存账单</button></form></div>
  </main>
</template>
