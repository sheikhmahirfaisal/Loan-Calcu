/**
 * Loan Calculator - Main Application Controller
 * Coordinates form state, palettes, presets, sliders, Compare scenarios, Goal-Seek,
 * Upfront fees/Effective APR, Milestones, Bulk extra editor, URL sync, schedule, and charts.
 */

import { LoanCalculator } from './calculator.js';
import { ScheduleManager } from './schedule.js';
import { ChartsManager } from './charts.js';

window.app = null;

const STORAGE_KEY = 'loan-calc-state';
const SCENARIOS_KEY = 'loan-calc-scenarios';
const THEME_KEY = 'loan-calc-theme';
const PALETTE_KEY = 'loan-calc-palette';
const MAX_SCENARIOS = 3;

const PALETTE_ICON_COLORS = {
    navy: ['#1e3a8a', '#fbbf24'],
    emerald: ['#046c4e', '#f87171'],
    brass: ['#14532d', '#fb923c'],
    cobalt: ['#1e40af', '#fb923c']
};

const CURRENCY_METRIC_IDS = new Set([
    'scheduled-payment',
    'total-early-payments',
    'total-interest'
]);

const FREQUENCY_LABELS = {
    12: 'Monthly',
    24: 'Semi-monthly',
    26: 'Bi-weekly',
    52: 'Weekly',
    60: 'Custom 60/yr'
};

const FIELD_LABELS = {
    'loan-amount': 'Loan amount',
    'interest-rate': 'Annual interest rate',
    'loan-period': 'Term (years)',
    'start-date': 'First payment date',
    'recurring-extra': 'Recurring extra',
    'fee-value': 'Upfront fee'
};

const TERM_GLOSSARY = {
    principal: {
        title: 'Loan amount',
        body: 'The total money you borrow from the lender before any interest or fees are added.',
        example: 'Example: borrowing ৳5,00,000 for a car means your starting balance is ৳5,00,000.'
    },
    apr: {
        title: 'Annual interest rate',
        body: 'The yearly percentage fee the lender charges for letting you use their money.',
        example: 'Example: 12% a year equals about 1% charged each month on what you still owe.'
    },
    term: {
        title: 'Loan term',
        body: 'How many years you have to finish paying the loan back from start to zero.',
        example: 'A longer term lowers each bill, but you pay more total interest over time.'
    },
    frequency: {
        title: 'Payments per year',
        body: 'How often you make a payment. Paying more often shrinks your balance sooner.',
        example: 'Monthly = 12 times/yr, Bi-weekly = 26 times/yr, Weekly = 52 times/yr.'
    },
    'start-date': {
        title: 'First payment date',
        body: 'The day your very first scheduled payment is due. All later dates step forward from here.',
        example: 'Used to label rows in the Payment schedule and your final payoff month.'
    },
    'recurring-extra': {
        title: 'Recurring extra payment',
        body: 'An optional bonus amount added to every payment. Every extra taka goes straight toward paying down what you owe, not interest.',
        example: 'Adding ৳2,000 extra each month can shave months or years off your loan.'
    },
    'upfront-fee': {
        title: 'Upfront / processing fee',
        body: 'A one-time charge when the loan starts (flat amount or % of the loan). It raises your true Effective APR because you receive less net cash.',
        example: 'Example: a 1.5% fee on ৳10,00,000 adds ৳15,000 to your true total cost.'
    },
    'scheduled-payment': {
        title: 'Scheduled payment',
        body: 'Your regular fixed bill for each period. Early bills go mostly to interest; later bills go mostly to the loan itself.',
        example: 'This stays the same every period unless your final payoff needs less.'
    },
    'total-interest': {
        title: 'Total interest',
        body: 'The total extra cost you pay on top of the money you actually borrowed.',
        example: 'Lower interest rate, shorter term, or extra payments all make this number smaller.'
    },
    'extra-payments': {
        title: 'Total extra payments',
        body: 'The combined sum of all bonus amounts you put toward your loan balance across the whole schedule.',
        example: 'Includes both recurring extra amounts and any one-time edits in the schedule table.'
    },
    'scheduled-count': {
        title: 'Scheduled payments',
        body: 'The original number of payments you agreed to make if you never pay anything extra.',
        example: 'Example: a 5-year monthly loan starts with 5 × 12 = 60 scheduled payments.'
    },
    'actual-count': {
        title: 'Actual payments',
        body: 'How many payments it really takes to hit 0 once your extra payments are included.',
        example: 'If scheduled is 60 and actual is 48, you finish a full year early.'
    }
};

const PRESETS = {
    personal: {
        amountByCurrency: { BDT: 500000, INR: 400000, USD: 15000, EUR: 14000, GBP: 12000 },
        annualInterestRate: 11.5,
        loanPeriodYears: 5,
        paymentsPerYear: 12
    },
    auto: {
        amountByCurrency: { BDT: 2500000, INR: 1200000, USD: 32000, EUR: 30000, GBP: 26000 },
        annualInterestRate: 9.25,
        loanPeriodYears: 6,
        paymentsPerYear: 12
    },
    home: {
        amountByCurrency: { BDT: 8000000, INR: 6000000, USD: 350000, EUR: 320000, GBP: 280000 },
        annualInterestRate: 7.25,
        loanPeriodYears: 20,
        paymentsPerYear: 12
    }
};

function getLocalTodayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

class LoanCalculatorApp {
    constructor() {
        this.calculator = new LoanCalculator();
        this.scheduleManager = new ScheduleManager(this.calculator);
        this.chartsManager = new ChartsManager(this.calculator);
        this.extraPayments = [];
        this.scenarios = [];
        this.currentParams = null;
        this.baselineSchedule = null;
        this.baselineSummary = null;
        this.modalConfirmCallback = null;
        this.recalcTimer = null;
        this.sliderRaf = null;
        this.chartMode = 'balance';
        this.showBaseline = true;
        this.metricValues = new Map();
        this.metricFrames = new Map();
        this.activeInfoBtn = null;
        this.goalPayoffSolution = null;
        this.goalBorrowingPrincipal = 0;
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.defaults = {
            loanAmount: 500000,
            annualInterestRate: 11.50,
            loanPeriodYears: 5,
            paymentsPerYear: 12,
            lenderName: '',
            currency: 'BDT',
            recurringExtra: 0,
            feeType: 'flat',
            feeValue: 0
        };

        this.init();
    }

    init() {
        this.initLoader();

        this.bindEvents();
        this.syncThemeButton();
        this.syncPaletteButtons();
        this.loadInitialState();
        this.loadScenarios();
        this.syncSliders();
        this.calculate({ silent: true, validateUI: false, animateNumbers: false });
        this.renderCompare();
    }

    initLoader() {
        const overlay = document.getElementById('loader-overlay');
        if (!overlay) return;

        overlay.hidden = false;
        overlay.classList.remove('is-leaving');

        const falconBtn = document.getElementById('loader-falcon');
        const falconSvg = falconBtn?.querySelector('.falcon-svg');
        const progressBar = document.getElementById('loader-progress-bar');
        const statusEl = document.getElementById('loader-status');
        const skipBtn = document.getElementById('loader-skip');

        if (progressBar) progressBar.style.width = '0%';
        if (statusEl) statusEl.textContent = 'Preparing your repayment ledger';

        const DURATION = 2000;
        const start = performance.now();
        let closed = false;
        let rafId = null;

        const dismiss = () => {
            if (closed) return;
            closed = true;
            cancelAnimationFrame(rafId);
            document.removeEventListener('keydown', onLoaderEsc);
            overlay.removeEventListener('mousemove', onMove);
            overlay.classList.add('is-leaving');
            setTimeout(() => { overlay.hidden = true; }, 280);
        };

        const onLoaderEsc = (e) => { if (e.key === 'Escape') dismiss(); };
        const triggerFlap = () => {
            if (!falconBtn) return;
            falconBtn.classList.remove('is-flapping');
            void falconBtn.offsetWidth;
            falconBtn.classList.add('is-flapping');
        };
        const onMove = (e) => {
            if (!falconSvg || this.reducedMotion) return;
            const x = (e.clientX / window.innerWidth - 0.5) * 2;
            const y = (e.clientY / window.innerHeight - 0.5) * 2;
            falconSvg.style.setProperty('--fx', `${(x * 10).toFixed(1)}px`);
            falconSvg.style.setProperty('--fy', `${(y * 8).toFixed(1)}px`);
            falconSvg.style.setProperty('--fr', `${(x * 7).toFixed(1)}deg`);
        };

        overlay.addEventListener('mousemove', onMove);
        if (falconBtn) falconBtn.onclick = triggerFlap;
        if (skipBtn) skipBtn.onclick = dismiss;
        document.addEventListener('keydown', onLoaderEsc);

        const step = (now) => {
            if (closed) return;
            const pct = Math.min(1, (now - start) / DURATION);
            if (progressBar) progressBar.style.width = `${(pct * 100).toFixed(1)}%`;
            if (statusEl) {
                if (pct >= 0.8) statusEl.textContent = 'Ready';
                else if (pct >= 0.42) statusEl.textContent = 'Setting up charts & currency scales';
            }
            if (pct < 1) rafId = requestAnimationFrame(step);
            else dismiss();
        };
        rafId = requestAnimationFrame(step);
    }

    bindEvents() {
        document.getElementById('loan-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.calculate({ validateUI: true });
        });

        document.getElementById('reset-btn').addEventListener('click', () => this.handleReset());
        document.getElementById('clear-extra-btn').addEventListener('click', () => this.handleClearExtra());
        document.getElementById('add-extra-payment').addEventListener('click', () => this.switchSection('schedule'));
        document.getElementById('theme-toggle').addEventListener('click', () => this.toggleTheme());
        document.getElementById('copy-link-btn').addEventListener('click', () => this.copyShareLink());
        document.getElementById('pin-compare-btn').addEventListener('click', () => this.pinCurrentScenario());
        document.getElementById('compare-pin-current').addEventListener('click', () => this.pinCurrentScenario());
        document.getElementById('compare-clear-all').addEventListener('click', () => this.clearAllScenarios());
        document.getElementById('compare-go-calc').addEventListener('click', () => this.switchSection('calculator'));
        document.getElementById('replay-intro-btn').addEventListener('click', () => this.initLoader());
        document.getElementById('currency').addEventListener('change', (e) => this.handleCurrencyChange(e));

        document.querySelectorAll('.palette-swatch').forEach(btn => {
            btn.addEventListener('click', () => this.setPalette(btn.dataset.palette));
        });
        document.querySelectorAll('.preset-chip[data-preset]').forEach(btn => {
            btn.addEventListener('click', () => this.applyPreset(btn.dataset.preset));
        });
        document.querySelectorAll('[data-chart-mode]').forEach(btn => {
            btn.addEventListener('click', () => this.setChartMode(btn.dataset.chartMode));
        });
        document.getElementById('toggle-baseline-btn').addEventListener('click', () => this.toggleBaseline());

        this.bindSliderPair('loan-amount', 'loan-amount-range');
        this.bindSliderPair('interest-rate', 'interest-rate-range');
        this.bindSliderPair('loan-period', 'loan-period-range');

        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.switchSection(e.currentTarget.dataset.section);
            });
        });

        document.querySelectorAll('.footer-link[data-section]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.switchSection(e.currentTarget.dataset.section);
                window.scrollTo({ top: 0, behavior: this.reducedMotion ? 'auto' : 'smooth' });
            });
        });
        document.getElementById('footer-goal-seek')?.addEventListener('click', () => this.openGoalSeek());
        document.getElementById('footer-print')?.addEventListener('click', () => this.openPrintModal());
        document.getElementById('footer-replay-intro')?.addEventListener('click', () => this.initLoader());

        // Schedule view toggle, filter, & bulk extra editor
        document.querySelectorAll('[data-schedule-view]').forEach(btn => {
            btn.addEventListener('click', () => this.scheduleManager.setViewMode(btn.dataset.scheduleView));
        });
        document.getElementById('schedule-filter').addEventListener('change', (e) => {
            this.scheduleManager.setFilter(e.target.value);
        });
        document.getElementById('bulk-apply-range').addEventListener('click', () => this.applyBulkRange());
        document.getElementById('bulk-apply-every').addEventListener('click', () => this.applyBulkEvery());
        document.getElementById('bulk-clear-range').addEventListener('click', () => this.clearBulkRange());

        // Goal-seek modal
        document.getElementById('open-goal-seek-btn').addEventListener('click', () => this.openGoalSeek());
        document.getElementById('goal-seek-close').addEventListener('click', () => document.getElementById('goal-seek-modal').close());
        document.querySelectorAll('[data-goal-mode]').forEach(btn => {
            btn.addEventListener('click', () => this.setGoalMode(btn.dataset.goalMode));
        });
        document.getElementById('goal-target-date').addEventListener('change', () => this.solveGoalPayoff());
        document.querySelectorAll('[data-cut-years]').forEach(btn => {
            btn.addEventListener('click', () => this.cutYearsGoal(parseInt(btn.dataset.cutYears, 10)));
        });
        document.getElementById('goal-payoff-apply').addEventListener('click', () => this.applyGoalPayoff());
        ['goal-target-payment', 'goal-rate', 'goal-years', 'goal-freq'].forEach(id => {
            document.getElementById(id).addEventListener('input', () => this.solveGoalBorrowing());
            document.getElementById(id).addEventListener('change', () => this.solveGoalBorrowing());
        });
        document.getElementById('goal-borrowing-apply').addEventListener('click', () => this.applyGoalBorrowing());

        // Exports & Print / PDF
        document.getElementById('download-csv-btn').addEventListener('click', () => {
            if (this.currentParams) this.scheduleManager.exportCSV(this.currentParams);
        });
        document.getElementById('print-btn').addEventListener('click', () => this.openPrintModal());
        document.getElementById('download-pdf-btn').addEventListener('click', () => this.openPrintModal());
        document.getElementById('print-modal-close').addEventListener('click', () => document.getElementById('print-modal').close());
        document.getElementById('print-summary-btn').addEventListener('click', () => this.runPrint('summary'));
        document.getElementById('print-full-btn').addEventListener('click', () => this.runPrint('full'));
        window.addEventListener('beforeprint', () => this.preparePrintReport());
        window.addEventListener('afterprint', () => this.cleanupPrintReport());

        document.getElementById('modal-cancel').addEventListener('click', () => this.closeModal());
        document.getElementById('modal-confirm').addEventListener('click', () => this.confirmModal());
        document.addEventListener('keydown', (e) => this.handleKeydown(e));

        // Glossary popover
        document.querySelectorAll('.info-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleTermPopover(btn);
            });
        });
        document.getElementById('term-popover-close').addEventListener('click', () => this.closeTermPopover());
        document.addEventListener('click', (e) => {
            const pop = document.getElementById('term-popover');
            if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.closest('.info-btn')) {
                this.closeTermPopover();
            }
        });
        window.addEventListener('resize', () => this.closeTermPopover());

        // Form field validation & live recalc
        document.querySelectorAll('#loan-form input, #loan-form select').forEach(input => {
            if (input.id === 'currency' || input.classList.contains('range-slider')) return;
            input.addEventListener('blur', (e) => this.validateField(e.target));
            input.addEventListener('input', (e) => {
                this.clearFieldError(e.target);
                this.clearActivePreset();
                this.syncSliders();
                this.scheduleRecalc();
            });
            if (input.tagName === 'SELECT' || input.type === 'date') {
                input.addEventListener('change', () => this.scheduleRecalc());
            }
        });
    }

    bindSliderPair(inputId, rangeId) {
        const input = document.getElementById(inputId);
        const range = document.getElementById(rangeId);
        if (!input || !range) return;
        range.addEventListener('input', () => {
            input.value = range.value;
            this.clearFieldError(input);
            this.clearActivePreset();
            this.updateSliderVisual(range);
            if (inputId === 'interest-rate') this.updateRateReadout();

            cancelAnimationFrame(this.sliderRaf);
            this.sliderRaf = requestAnimationFrame(() => {
                this.calculate({ silent: true, validateUI: false, animateNumbers: false, instantChart: true });
            });
        });
    }

    updateSliderVisual(range) {
        const min = parseFloat(range.min) || 0;
        const max = parseFloat(range.max) || 100;
        const val = Math.min(max, Math.max(min, parseFloat(range.value) || min));
        range.style.setProperty('--pct', `${max > min ? ((val - min) / (max - min)) * 100 : 0}%`);
    }

    updateRateReadout() {
        const readout = document.getElementById('rate-readout');
        const rate = parseFloat(document.getElementById('interest-rate').value) || 0;
        if (readout) readout.textContent = `${rate.toFixed(2)}%`;
    }

    syncSliders() {
        [['loan-amount', 'loan-amount-range'], ['interest-rate', 'interest-rate-range'], ['loan-period', 'loan-period-range']]
            .forEach(([inputId, rangeId]) => {
                const input = document.getElementById(inputId);
                const range = document.getElementById(rangeId);
                if (!input || !range) return;
                const num = parseFloat(input.value) || 0;
                range.value = inputId === 'loan-amount' && num > parseFloat(range.max)
                    ? range.max
                    : Math.min(parseFloat(range.max), Math.max(parseFloat(range.min), num));
                this.updateSliderVisual(range);
            });
        this.updateRateReadout();
    }

    applyPreset(name) {
        const preset = PRESETS[name];
        if (!preset) return;
        const currency = document.getElementById('currency').value || 'BDT';
        document.getElementById('loan-amount').value = preset.amountByCurrency[currency] || preset.amountByCurrency.USD;
        document.getElementById('interest-rate').value = preset.annualInterestRate;
        document.getElementById('loan-period').value = preset.loanPeriodYears;
        document.getElementById('payments-per-year').value = preset.paymentsPerYear;

        document.querySelectorAll('.preset-chip[data-preset]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.preset === name);
        });
        this.syncSliders();
        this.calculate({ silent: true, validateUI: false });
    }

    clearActivePreset() {
        document.querySelectorAll('.preset-chip[data-preset]').forEach(btn => btn.classList.remove('active'));
    }

    setChartMode(mode) {
        this.chartMode = ['yearly', 'cumulative'].includes(mode) ? mode : 'balance';
        document.querySelectorAll('[data-chart-mode]').forEach(btn => {
            const active = btn.dataset.chartMode === this.chartMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        this.syncBaselineToggle();
        this.refreshCharts();
    }

    toggleBaseline() {
        this.showBaseline = !this.showBaseline;
        this.syncBaselineToggle();
        this.refreshCharts();
    }

    syncBaselineToggle() {
        const btn = document.getElementById('toggle-baseline-btn');
        if (!btn) return;
        const show = Boolean(this.baselineSchedule) && this.chartMode === 'balance';
        btn.hidden = !show;
        btn.classList.toggle('active', this.showBaseline);
        btn.setAttribute('aria-pressed', String(this.showBaseline));
    }

    refreshCharts(instant = false) {
        if (!this.scheduleManager.currentSummary) return;
        this.chartsManager.updateCharts(
            this.scheduleManager.currentSchedule,
            this.scheduleManager.currentSummary,
            {
                baselineSchedule: this.baselineSchedule,
                mode: this.chartMode,
                showBaseline: this.showBaseline,
                instant,
                onYearClick: (year) => {
                    this.scheduleManager.setFilter(`year-${year}`);
                    this.scheduleManager.setViewMode('periods', { userInitiated: true });
                    this.switchSection('schedule');
                }
            }
        );
    }

    setPalette(palette) {
        if (!PALETTE_ICON_COLORS[palette]) return;
        if (palette === 'navy') delete document.documentElement.dataset.palette;
        else document.documentElement.dataset.palette = palette;
        try { localStorage.setItem(PALETTE_KEY, palette); } catch {}
        this.syncPaletteButtons();
        this.refreshCharts(true);
        if (this.scenarios.length > 0) this.renderCompare();
    }

    syncPaletteButtons() {
        const active = document.documentElement.dataset.palette || 'navy';
        document.querySelectorAll('.palette-swatch').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.palette === active));
        });
        const icon = document.querySelector('link[rel="icon"]');
        const colors = PALETTE_ICON_COLORS[active] || PALETTE_ICON_COLORS.navy;
        if (icon) {
            const bg = encodeURIComponent(colors[0]);
            const bar = encodeURIComponent(colors[1]);
            icon.href = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='2' y='2' width='28' height='28' rx='7' fill='%23fff'/%3E%3Crect x='5' y='4' width='17' height='24' rx='3' fill='none' stroke='${bg}' stroke-width='2.2'/%3E%3Cpath d='M5 11.5H22M9 8H13' stroke='${bg}' stroke-width='2' stroke-linecap='round'/%3E%3Crect x='8.5' y='15' width='4' height='4' rx='.7' fill='none' stroke='${bar}' stroke-width='1.8'/%3E%3Crect x='14.5' y='15' width='4' height='4' rx='.7' fill='none' stroke='${bg}' stroke-width='1.8'/%3E%3Crect x='8.5' y='21.5' width='4' height='4' rx='.7' fill='none' stroke='${bg}' stroke-width='1.8'/%3E%3Ccircle cx='22.5' cy='20.5' r='6.5' fill='%23fff' stroke='${bar}' stroke-width='2.2'/%3E%3Ctext x='22.5' y='24' text-anchor='middle' font-family='sans-serif' font-size='9.5' font-weight='700' fill='${bar}'%3E$%3C/text%3E%3C/svg%3E`;
        }
    }

    scheduleRecalc() {
        clearTimeout(this.recalcTimer);
        this.recalcTimer = setTimeout(() => {
            const params = this.getFormValues();
            if (this.calculator.validateParams(params).valid) {
                this.calculate({ silent: true, validateUI: false });
            }
        }, 200);
    }

    loadInitialState() {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch {}
        const fromUrl = this.readUrlParams();
        const state = {
            ...this.defaults,
            startDate: getLocalTodayISO(),
            ...(saved && typeof saved === 'object' ? saved : {}),
            ...fromUrl
        };
        this.applyFormValues(state);
        if (state.feeValue > 0) {
            document.getElementById('advanced-terms-drawer').open = true;
        }
        if (Array.isArray(fromUrl.extraPayments)) {
            this.extraPayments = fromUrl.extraPayments;
        } else if (saved && Array.isArray(saved.extraPayments)) {
            this.extraPayments = saved.extraPayments.filter(
                ep => ep && Number(ep.paymentNumber) > 0 && Number(ep.amount) >= 0
            );
        }
    }

    readUrlParams() {
        const sp = new URLSearchParams(window.location.search);
        const out = {};
        if (sp.has('amount')) out.loanAmount = parseFloat(sp.get('amount')) || this.defaults.loanAmount;
        if (sp.has('rate')) out.annualInterestRate = parseFloat(sp.get('rate')) || 0;
        if (sp.has('years')) out.loanPeriodYears = parseInt(sp.get('years'), 10) || this.defaults.loanPeriodYears;
        if (sp.has('freq')) out.paymentsPerYear = parseInt(sp.get('freq'), 10) || this.defaults.paymentsPerYear;
        if (sp.has('start')) out.startDate = sp.get('start');
        if (sp.has('currency')) out.currency = sp.get('currency');
        if (sp.has('lender')) out.lenderName = sp.get('lender');
        if (sp.has('recurring')) out.recurringExtra = parseFloat(sp.get('recurring')) || 0;
        if (sp.has('feeType')) out.feeType = sp.get('feeType') === 'pct' ? 'pct' : 'flat';
        if (sp.has('fee')) out.feeValue = parseFloat(sp.get('fee')) || 0;
        if (sp.has('extras')) {
            out.extraPayments = sp.get('extras')
                .split(',')
                .map(pair => {
                    const [p, a] = pair.split(':').map(Number);
                    return p > 0 && a >= 0 ? { paymentNumber: p, amount: a } : null;
                })
                .filter(Boolean);
        }
        return out;
    }

    persistState(params) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...params, extraPayments: this.extraPayments }));
        } catch {}

        try {
            const sp = new URLSearchParams();
            sp.set('amount', String(params.loanAmount));
            sp.set('rate', String(params.annualInterestRate));
            sp.set('years', String(params.loanPeriodYears));
            sp.set('freq', String(params.paymentsPerYear));
            sp.set('start', params.startDate);
            sp.set('currency', params.currency);
            if (params.lenderName) sp.set('lender', params.lenderName);
            if (params.recurringExtra > 0) sp.set('recurring', String(params.recurringExtra));
            if (params.feeValue > 0) {
                sp.set('feeType', params.feeType);
                sp.set('fee', String(params.feeValue));
            }
            if (this.extraPayments.length > 0) {
                sp.set('extras', this.extraPayments.map(ep => `${ep.paymentNumber}:${ep.amount}`).join(','));
            }
            history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}${window.location.hash}`);
        } catch {}
    }

    applyFormValues(state) {
        document.getElementById('loan-amount').value = state.loanAmount;
        document.getElementById('interest-rate').value = state.annualInterestRate;
        document.getElementById('loan-period').value = state.loanPeriodYears;
        document.getElementById('payments-per-year').value = state.paymentsPerYear;
        document.getElementById('start-date').value = state.startDate || getLocalTodayISO();
        document.getElementById('lender-name').value = state.lenderName || '';
        document.getElementById('currency').value = state.currency || 'BDT';
        document.getElementById('recurring-extra').value = state.recurringExtra > 0 ? state.recurringExtra : '';
        document.getElementById('fee-type').value = state.feeType === 'pct' ? 'pct' : 'flat';
        document.getElementById('fee-value').value = state.feeValue > 0 ? state.feeValue : '';
        this.calculator.setCurrency(state.currency || 'BDT');
    }

    loadDefaults() {
        this.applyFormValues({ ...this.defaults, startDate: getLocalTodayISO() });
        this.clearActivePreset();
        this.syncSliders();
    }

    calculate({ silent = false, validateUI = true, animateNumbers = true, instantChart = false } = {}) {
        const params = this.getFormValues();
        if (validateUI) {
            if (!this.validateForm()) return;
        } else if (!this.calculator.validateParams(params).valid) {
            return;
        }

        this.clearErrorSummary();
        this.currentParams = params;
        this.calculator.setCurrency(params.currency);

        const { schedule, summary } = this.calculator.generateSchedule({
            ...params,
            extraPayments: this.extraPayments
        });

        if (summary.totalEarlyPayments > 0) {
            const baseline = this.calculator.generateSchedule({
                ...params,
                extraPayments: [],
                recurringExtra: 0
            });
            this.baselineSchedule = baseline.schedule;
            this.baselineSummary = baseline.summary;
        } else {
            this.baselineSchedule = null;
            this.baselineSummary = null;
        }

        this.updateSummary(summary, params, animateNumbers);
        this.updateRatioStrip(summary);
        this.updateMilestones(summary);
        this.updateFeePreview(summary);
        this.syncBaselineToggle();
        this.scheduleManager.render(schedule, summary);
        this.refreshCharts(instantChart);
        this.renderExtraPaymentInputs(schedule, params.recurringExtra);
        this.persistState(params);

        if (!silent) this.showToast('Calculation updated', 'success');
    }

    getFormValues() {
        return {
            loanAmount: parseFloat(document.getElementById('loan-amount').value) || 0,
            annualInterestRate: parseFloat(document.getElementById('interest-rate').value) || 0,
            loanPeriodYears: parseInt(document.getElementById('loan-period').value, 10) || 0,
            paymentsPerYear: parseInt(document.getElementById('payments-per-year').value, 10) || 12,
            startDate: document.getElementById('start-date').value,
            lenderName: document.getElementById('lender-name').value.trim(),
            currency: document.getElementById('currency').value,
            recurringExtra: parseFloat(document.getElementById('recurring-extra').value) || 0,
            feeType: document.getElementById('fee-type').value === 'pct' ? 'pct' : 'flat',
            feeValue: parseFloat(document.getElementById('fee-value').value) || 0
        };
    }

    updateFeePreview(summary) {
        const el = document.getElementById('fee-preview-help');
        if (!el) return;
        el.textContent = summary.upfrontFee > 0
            ? `Fee: ${this.calculator.formatCurrency(summary.upfrontFee)} · Effective APR ${summary.effectiveAPR.toFixed(2)}%`
            : 'Included in total cost & effective APR';
    }

    setMetricValue(id, target, animate = true) {
        const el = document.getElementById(id);
        if (!el) return;
        const format = (v) => CURRENCY_METRIC_IDS.has(id)
            ? this.calculator.formatCurrency(v)
            : this.calculator.formatNumber(Math.round(v));

        cancelAnimationFrame(this.metricFrames.get(id));
        const prev = this.metricValues.get(id);
        this.metricValues.set(id, target);

        if (!animate || this.reducedMotion || prev === undefined || Math.abs(target - prev) < 0.01) {
            el.textContent = format(target);
            return;
        }
        const start = performance.now();
        const tick = (now) => {
            const p = Math.min(1, (now - start) / 220);
            el.textContent = format(prev + (target - prev) * (1 - Math.pow(1 - p, 3)));
            if (p < 1) this.metricFrames.set(id, requestAnimationFrame(tick));
        };
        this.metricFrames.set(id, requestAnimationFrame(tick));
    }

    updateSummary(summary, params = this.currentParams, animate = true) {
        if (!summary) return;
        this.setMetricValue('scheduled-payment', summary.scheduledPayment, animate);
        this.setMetricValue('scheduled-payments', summary.scheduledNumberOfPayments, animate);
        this.setMetricValue('actual-payments', summary.actualNumberOfPayments, animate);
        this.setMetricValue('total-early-payments', summary.totalEarlyPayments, animate);
        this.setMetricValue('total-interest', summary.totalInterest, animate);

        const savedInterestEl = document.getElementById('interest-saved-detail');
        if (savedInterestEl) {
            const saved = this.baselineSummary ? this.baselineSummary.totalInterest - summary.totalInterest : 0;
            savedInterestEl.textContent = saved > 0.01
                ? `${this.calculator.formatCurrency(saved)} saved vs scheduled`
                : 'Cost of borrowing';
        }

        const diff = summary.scheduledNumberOfPayments - summary.actualNumberOfPayments;
        const detailEl = document.getElementById('payments-saved-detail');
        if (detailEl) {
            const payoff = summary.payoffDate
                ? summary.payoffDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
                : null;
            if (payoff && diff > 0) detailEl.textContent = `Paid off ${payoff} · ${diff} fewer`;
            else if (payoff) detailEl.textContent = `Paid off ${payoff}`;
            else detailEl.textContent = diff > 0 ? `${diff} fewer vs scheduled` : 'Same as scheduled';
        }

        const metaEl = document.getElementById('summary-meta');
        if (metaEl && params) {
            const freq = FREQUENCY_LABELS[params.paymentsPerYear] || `${params.paymentsPerYear}/yr`;
            const parts = [`${params.annualInterestRate.toFixed(2)}% APR`, `${params.loanPeriodYears} yr`, freq];
            if (summary.upfrontFee > 0) {
                parts.push(`Effective ${summary.effectiveAPR.toFixed(2)}%`);
            }
            if (params.lenderName) parts.unshift(params.lenderName);
            metaEl.textContent = parts.join(' · ');
        }
    }

    updateRatioStrip(summary) {
        const principal = summary.totalPrincipal || summary.loanAmount || 0;
        const interest = summary.totalInterest || 0;
        const total = principal + interest;
        const pPct = total > 0 ? (principal / total) * 100 : 100;
        const iPct = 100 - pPct;

        document.getElementById('ratio-bar-principal').style.width = `${pPct.toFixed(2)}%`;
        document.getElementById('ratio-bar-interest').style.width = `${iPct.toFixed(2)}%`;
        document.getElementById('ratio-principal-label').textContent = `Principal ${pPct.toFixed(1)}%`;
        document.getElementById('ratio-interest-label').textContent = `Interest ${iPct.toFixed(1)}%`;

        const pill = document.getElementById('savings-pill');
        const saved = this.baselineSummary ? this.baselineSummary.totalInterest - summary.totalInterest : 0;
        const fewer = summary.scheduledNumberOfPayments - summary.actualNumberOfPayments;
        if (saved > 0.01 || fewer > 0) {
            const bits = [];
            if (fewer > 0) bits.push(`${fewer} fewer`);
            if (saved > 0.01) bits.push(`${this.calculator.formatCompactCurrency(saved)} saved`);
            pill.textContent = bits.join(' · ');
            pill.hidden = false;
        } else {
            pill.hidden = true;
        }
    }

    updateMilestones(summary) {
        const fmt = (m) => {
            if (!m) return '—';
            const mo = m.paymentDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
            return `#${m.paymentNumber} · ${mo}`;
        };
        const ms = summary.milestones || {};
        document.getElementById('milestone-crossover').textContent = fmt(ms.crossover);
        document.getElementById('milestone-half-interest').textContent = fmt(ms.halfInterest);
        document.getElementById('milestone-half-balance').textContent = fmt(ms.halfBalance);
    }

    renderExtraPaymentInputs(schedule, recurringExtra = 0) {
        const container = document.getElementById('extra-payments-container');
        if (!container) return;

        const displayCount = Math.min(6, schedule.length);
        const rows = [];
        for (let i = 1; i <= displayCount; i++) {
            const row = schedule.find(r => r.paymentNumber === i);
            const amount = row ? row.extraPayment : recurringExtra;
            rows.push(`
                <div class="extra-payment-row">
                    <label class="extra-period-label" for="extra-period-${i}">Period ${i}</label>
                    <input type="number"
                           id="extra-period-${i}"
                           class="extra-payment-input${amount > 0 ? ' has-value' : ''}"
                           data-payment-number="${i}"
                           value="${amount > 0 ? amount.toFixed(2) : ''}"
                           min="0"
                           step="0.01"
                           placeholder="0.00"
                           aria-label="Extra payment for period ${i}">
                    <button type="button" class="btn btn-icon btn-remove-extra" data-payment-number="${i}" aria-label="Clear extra payment for period ${i}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                    </button>
                </div>
            `);
        }
        container.innerHTML = rows.join('');

        container.querySelectorAll('.extra-payment-input').forEach(input => {
            input.addEventListener('change', (e) => this.handleExtraPaymentInput(e));
        });
        container.querySelectorAll('.btn-remove-extra').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.handleExtraPaymentChange(parseInt(e.currentTarget.dataset.paymentNumber, 10), 0);
            });
        });
    }

    handleExtraPaymentInput(e) {
        const input = e.target;
        const paymentNumber = parseInt(input.dataset.paymentNumber, 10);
        const value = parseFloat(input.value) || 0;
        if (value < 0) {
            input.value = '';
            this.showToast('Extra payment cannot be negative', 'error');
            return;
        }
        this.handleExtraPaymentChange(paymentNumber, value);
    }

    updateExtraPayment(paymentNumber, amount) {
        const recurring = this.currentParams?.recurringExtra || 0;
        const index = this.extraPayments.findIndex(ep => ep.paymentNumber === paymentNumber);
        if (amount > 0 || (amount === 0 && recurring > 0)) {
            if (index >= 0) this.extraPayments[index].amount = amount;
            else this.extraPayments.push({ paymentNumber, amount });
            this.extraPayments.sort((a, b) => a.paymentNumber - b.paymentNumber);
        } else if (index >= 0) {
            this.extraPayments.splice(index, 1);
        }
    }

    handleExtraPaymentChange(paymentNumber, amount) {
        this.updateExtraPayment(paymentNumber, amount);
        this.calculate({ silent: true, validateUI: false });
    }

    /* Bulk extra-payment toolbar */
    applyBulkRange() {
        const total = this.scheduleManager.currentSummary?.scheduledNumberOfPayments || 0;
        const amount = parseFloat(document.getElementById('bulk-amount').value);
        const from = Math.max(1, parseInt(document.getElementById('bulk-from').value, 10) || 1);
        const to = Math.min(total || 600, parseInt(document.getElementById('bulk-to').value, 10) || total);
        if (!Number.isFinite(amount) || amount < 0) {
            this.showToast('Enter a valid non-negative bulk amount', 'error');
            return;
        }
        if (from > to) {
            this.showToast('"From" period must be less than or equal to "To"', 'error');
            return;
        }
        for (let p = from; p <= to; p++) this.updateExtraPayment(p, amount);
        this.calculate({ silent: true, validateUI: false });
        this.showToast(`Applied ${this.calculator.formatCurrency(amount)} to periods ${from}–${to}`, 'success');
    }

    applyBulkEvery() {
        const total = this.scheduleManager.currentSummary?.scheduledNumberOfPayments || 0;
        const amount = parseFloat(document.getElementById('bulk-amount').value);
        const every = parseInt(document.getElementById('bulk-every').value, 10);
        if (!Number.isFinite(amount) || amount < 0) {
            this.showToast('Enter a valid non-negative bulk amount', 'error');
            return;
        }
        if (!every || every < 1) {
            this.showToast('Enter a valid interval (1 or greater)', 'error');
            return;
        }
        let count = 0;
        for (let p = every; p <= total; p += every) {
            this.updateExtraPayment(p, amount);
            count++;
        }
        this.calculate({ silent: true, validateUI: false });
        this.showToast(`Applied ${this.calculator.formatCurrency(amount)} to ${count} periods (every ${every})`, 'success');
    }

    clearBulkRange() {
        const total = this.scheduleManager.currentSummary?.scheduledNumberOfPayments || 0;
        const from = Math.max(1, parseInt(document.getElementById('bulk-from').value, 10) || 1);
        const to = Math.min(total || 600, parseInt(document.getElementById('bulk-to').value, 10) || total);
        for (let p = from; p <= to; p++) {
            this.extraPayments = this.extraPayments.filter(ep => ep.paymentNumber !== p);
        }
        this.calculate({ silent: true, validateUI: false });
        this.showToast(`Cleared overrides for periods ${from}–${to}`, 'success');
    }

    /* Compare scenarios (up to 3) */
    loadScenarios() {
        try {
            const raw = JSON.parse(localStorage.getItem(SCENARIOS_KEY) || '[]');
            this.scenarios = Array.isArray(raw) ? raw.slice(0, MAX_SCENARIOS) : [];
        } catch {
            this.scenarios = [];
        }
        this.updateCompareBadge();
    }

    saveScenarios() {
        try { localStorage.setItem(SCENARIOS_KEY, JSON.stringify(this.scenarios)); } catch {}
        this.updateCompareBadge();
    }

    updateCompareBadge() {
        const badge = document.getElementById('compare-count');
        if (!badge) return;
        badge.textContent = String(this.scenarios.length);
        badge.hidden = this.scenarios.length === 0;
    }

    pinCurrentScenario() {
        if (!this.currentParams) return;
        if (this.scenarios.length >= MAX_SCENARIOS) {
            this.showToast(`Maximum ${MAX_SCENARIOS} pinned scenarios — remove one in Compare`, 'warning');
            this.switchSection('compare');
            return;
        }
        const p = this.currentParams;
        const defaultName = p.lenderName
            ? `${p.lenderName} — ${p.annualInterestRate.toFixed(2)}%`
            : `${this.calculator.formatCompactCurrency(p.loanAmount)} · ${p.annualInterestRate.toFixed(2)}% · ${p.loanPeriodYears}yr`;

        this.scenarios.push({
            id: `s-${Date.now()}`,
            label: defaultName,
            params: { ...p },
            extraPayments: this.extraPayments.map(ep => ({ ...ep }))
        });
        this.saveScenarios();
        this.renderCompare();
        this.showToast(`Pinned "${defaultName}" to Compare`, 'success');
    }

    clearAllScenarios() {
        this.scenarios = [];
        this.saveScenarios();
        this.renderCompare();
        this.showToast('Cleared all pinned scenarios', 'success');
    }

    renderCompare() {
        const empty = document.getElementById('compare-empty');
        const content = document.getElementById('compare-content');
        if (!empty || !content) return;

        if (this.scenarios.length === 0) {
            empty.hidden = false;
            content.hidden = true;
            return;
        }
        empty.hidden = true;
        content.hidden = false;

        const prevCurrency = this.calculator.currency;
        const results = this.scenarios.map((sc) => {
            this.calculator.setCurrency(sc.params.currency || prevCurrency);
            const run = this.calculator.generateSchedule({ ...sc.params, extraPayments: sc.extraPayments || [] });
            return { ...sc, schedule: run.schedule, summary: run.summary };
        });
        this.calculator.setCurrency(prevCurrency);

        const dotColors = ['var(--accent)', 'var(--interest)', 'var(--text-muted)'];
        const head = document.getElementById('compare-head');
        const body = document.getElementById('compare-body');

        head.innerHTML = `
            <tr>
                <th scope="col">Metric</th>
                ${results.map((r, i) => `
                    <th scope="col" class="compare-col-head">
                        <div class="compare-col-title">
                            <span class="compare-swatch" style="background:${dotColors[i % 3]}" aria-hidden="true"></span>
                            <span>${escapeHtml(r.label)}</span>
                        </div>
                        <div class="compare-col-actions">
                            <button type="button" class="compare-action-btn" data-sc-action="load" data-sc-id="${r.id}">Load</button>
                            <button type="button" class="compare-action-btn" data-sc-action="rename" data-sc-id="${r.id}">Rename</button>
                            <button type="button" class="compare-action-btn is-danger" data-sc-action="remove" data-sc-id="${r.id}">Remove</button>
                        </div>
                    </th>
                `).join('')}
            </tr>
        `;

        const base = results[0].summary;
        const fmtWith = (cur, fn) => {
            this.calculator.setCurrency(cur);
            const out = fn();
            this.calculator.setCurrency(prevCurrency);
            return out;
        };
        const deltaHtml = (val, baseVal, cur, lowerIsBetter = true) => {
            const diff = val - baseVal;
            if (Math.abs(diff) < 0.01) return 'Baseline';
            const cls = (lowerIsBetter ? diff < 0 : diff > 0) ? 'compare-delta-good' : 'compare-delta-bad';
            const sign = diff > 0 ? '+' : '−';
            return `<span class="${cls}">${sign}${fmtWith(cur, () => this.calculator.formatCurrency(Math.abs(diff)))}</span>`;
        };

        const rows = [
            ['Loan amount', (r) => fmtWith(r.params.currency, () => this.calculator.formatCurrency(r.summary.loanAmount))],
            ['Scheduled payment', (r) => fmtWith(r.params.currency, () => this.calculator.formatCurrency(r.summary.scheduledPayment))],
            ['Total interest', (r) => fmtWith(r.params.currency, () => this.calculator.formatCurrency(r.summary.totalInterest))],
            ['Upfront fees', (r) => fmtWith(r.params.currency, () => this.calculator.formatCurrency(r.summary.upfrontFee))],
            ['Effective APR', (r) => `${r.summary.effectiveAPR.toFixed(2)}%`],
            ['Total cost', (r) => fmtWith(r.params.currency, () => this.calculator.formatCurrency(r.summary.totalCost))],
            ['Payoff date', (r) => r.summary.payoffDate ? r.summary.payoffDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '—'],
            ['Payments', (r) => `${r.summary.actualNumberOfPayments} (${r.summary.scheduledNumberOfPayments} sched.)`],
            ['Δ total cost vs. #1', (r, i) => i === 0 ? 'Baseline' : deltaHtml(r.summary.totalCost, base.totalCost, r.params.currency)]
        ];

        body.innerHTML = rows.map(([label, fn]) => `
            <tr>
                <td style="font-weight:500;color:var(--text-secondary)">${label}</td>
                ${results.map((r, i) => `<td class="currency-cell">${fn(r, i)}</td>`).join('')}
            </tr>
        `).join('');

        head.querySelectorAll('[data-sc-action]').forEach(btn => {
            btn.addEventListener('click', () => this.handleScenarioAction(btn.dataset.scAction, btn.dataset.scId));
        });

        this.chartsManager.renderCompareCharts(results);
    }

    handleScenarioAction(action, id) {
        const idx = this.scenarios.findIndex(s => s.id === id);
        if (idx < 0) return;
        const sc = this.scenarios[idx];

        if (action === 'load') {
            this.applyFormValues(sc.params);
            this.extraPayments = (sc.extraPayments || []).map(ep => ({ ...ep }));
            document.getElementById('advanced-terms-drawer').open = (sc.params.feeValue || 0) > 0;
            this.syncSliders();
            this.calculate({ silent: true, validateUI: false });
            this.switchSection('calculator');
            this.showToast(`Loaded "${sc.label}"`, 'success');
        } else if (action === 'rename') {
            const next = prompt('Scenario name:', sc.label);
            if (next && next.trim()) {
                this.scenarios[idx].label = next.trim();
                this.saveScenarios();
                this.renderCompare();
            }
        } else if (action === 'remove') {
            this.scenarios.splice(idx, 1);
            this.saveScenarios();
            this.renderCompare();
        }
    }

    /* Goal-Seek reverse calculators */
    openGoalSeek() {
        const p = this.currentParams || this.getFormValues();
        const modal = document.getElementById('goal-seek-modal');
        const payoffInput = document.getElementById('goal-target-date');
        const defaultDate = new Date(p.startDate || getLocalTodayISO());
        defaultDate.setFullYear(defaultDate.getFullYear() + Math.max(1, p.loanPeriodYears - 1));
        payoffInput.value = `${defaultDate.getFullYear()}-${String(defaultDate.getMonth() + 1).padStart(2, '0')}-${String(defaultDate.getDate()).padStart(2, '0')}`;

        document.getElementById('goal-target-payment').value = Math.round(this.scheduleManager.currentSummary?.scheduledPayment || 15000);
        document.getElementById('goal-rate').value = p.annualInterestRate;
        document.getElementById('goal-years').value = p.loanPeriodYears;
        document.getElementById('goal-freq').value = p.paymentsPerYear;

        this.solveGoalPayoff();
        this.solveGoalBorrowing();
        modal.showModal();
    }

    setGoalMode(mode) {
        const isPayoff = mode !== 'borrowing';
        document.querySelectorAll('[data-goal-mode]').forEach(btn => {
            const active = btn.dataset.goalMode === (isPayoff ? 'payoff' : 'borrowing');
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        document.getElementById('goal-payoff-panel').hidden = !isPayoff;
        document.getElementById('goal-borrowing-panel').hidden = isPayoff;
    }

    cutYearsGoal(cut) {
        const p = this.currentParams || this.getFormValues();
        const targetYears = Math.max(1, p.loanPeriodYears - cut);
        const targetDate = new Date(p.startDate || getLocalTodayISO());
        targetDate.setFullYear(targetDate.getFullYear() + targetYears);
        document.getElementById('goal-target-date').value = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
        this.solveGoalPayoff();
    }

    solveGoalPayoff() {
        const p = this.currentParams || this.getFormValues();
        const targetDate = document.getElementById('goal-target-date').value;
        const resultEl = document.getElementById('goal-payoff-result');
        const applyBtn = document.getElementById('goal-payoff-apply');
        const sol = this.calculator.solveExtraForDate(p, targetDate);
        this.goalPayoffSolution = sol;

        if (!sol) {
            resultEl.textContent = 'Target date is too early — choose a later payoff date.';
            applyBtn.disabled = true;
            return;
        }
        const payoffLabel = sol.payoffDate
            ? sol.payoffDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
            : '';
        resultEl.innerHTML = sol.recurringExtra === 0
            ? `Your current schedule already finishes by <strong>${payoffLabel}</strong> (${sol.actualPeriods} payments).`
            : `Add <strong>${this.calculator.formatCurrency(sol.recurringExtra)}</strong> extra per period to finish in <strong>${sol.actualPeriods} payments</strong> (${payoffLabel}) and save <strong>${this.calculator.formatCurrency(sol.interestSaved)}</strong> in interest.`;
        applyBtn.disabled = false;
    }

    applyGoalPayoff() {
        if (!this.goalPayoffSolution) return;
        document.getElementById('recurring-extra').value = this.goalPayoffSolution.recurringExtra.toFixed(2);
        this.extraPayments = [];
        document.getElementById('goal-seek-modal').close();
        this.calculate({ silent: true, validateUI: false });
        this.showToast(`Applied ${this.calculator.formatCurrency(this.goalPayoffSolution.recurringExtra)}/period extra`, 'success');
    }

    solveGoalBorrowing() {
        const payment = parseFloat(document.getElementById('goal-target-payment').value) || 0;
        const rate = parseFloat(document.getElementById('goal-rate').value) || 0;
        const years = parseInt(document.getElementById('goal-years').value, 10) || 1;
        const freq = parseInt(document.getElementById('goal-freq').value, 10) || 12;
        const pv = this.calculator.solveMaxPrincipal(payment, rate, years, freq);
        this.goalBorrowingPrincipal = pv;

        const resultEl = document.getElementById('goal-borrowing-result');
        const applyBtn = document.getElementById('goal-borrowing-apply');
        if (pv <= 0) {
            resultEl.textContent = 'Enter a target payment greater than zero.';
            applyBtn.disabled = true;
            return;
        }
        resultEl.innerHTML = `Maximum borrowing power: <strong>${this.calculator.formatCurrency(pv)}</strong> at ${rate.toFixed(2)}% for ${years} yr (${FREQUENCY_LABELS[freq] || `${freq}/yr`}).`;
        applyBtn.disabled = false;
    }

    applyGoalBorrowing() {
        if (this.goalBorrowingPrincipal <= 0) return;
        document.getElementById('loan-amount').value = Math.round(this.goalBorrowingPrincipal);
        document.getElementById('interest-rate').value = document.getElementById('goal-rate').value;
        document.getElementById('loan-period').value = document.getElementById('goal-years').value;
        document.getElementById('payments-per-year').value = document.getElementById('goal-freq').value;
        this.syncSliders();
        document.getElementById('goal-seek-modal').close();
        this.calculate({ silent: true, validateUI: false });
        this.showToast(`Applied ${this.calculator.formatCurrency(Math.round(this.goalBorrowingPrincipal))} principal`, 'success');
    }

    handleCurrencyChange(e) {
        this.calculator.setCurrency(e.target.value);
        if (this.currentParams && this.scheduleManager.currentSummary) {
            this.currentParams.currency = e.target.value;
            this.updateSummary(this.scheduleManager.currentSummary, this.currentParams, false);
            this.updateRatioStrip(this.scheduleManager.currentSummary);
            this.updateFeePreview(this.scheduleManager.currentSummary);
            this.scheduleManager.applyFilter();
            this.refreshCharts(true);
            this.persistState(this.currentParams);
        }
    }

    openPrintModal() {
        document.getElementById('print-modal').showModal();
    }

    preparePrintReport() {
        const p = this.currentParams;
        const s = this.scheduleManager.currentSummary;
        if (!p || !s) return;

        const header = document.getElementById('print-report-header');
        if (header) {
            const generated = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
            const freq = FREQUENCY_LABELS[p.paymentsPerYear] || `${p.paymentsPerYear}/yr`;
            const startStr = p.startDate ? this.calculator.formatDate(new Date(p.startDate)) : '—';
            const terms = [
                ['Loan amount', this.calculator.formatCurrency(s.loanAmount)],
                ['Interest rate', `${p.annualInterestRate.toFixed(2)}%${s.upfrontFee > 0 ? ` (Eff. ${s.effectiveAPR.toFixed(2)}%)` : ''}`],
                ['Term & frequency', `${p.loanPeriodYears} yr · ${freq}`],
                ['First payment', startStr],
                ['Scheduled payment', this.calculator.formatCurrency(s.scheduledPayment)],
                ['Upfront fees', this.calculator.formatCurrency(s.upfrontFee || 0)],
                ['Extra / period', this.calculator.formatCurrency(p.recurringExtra || 0)],
                ['Total cost', this.calculator.formatCurrency(s.totalCost)]
            ];
            header.innerHTML = `
                <div class="print-header-top">
                    <h1>Loan Repayment Report${p.lenderName ? ` — ${escapeHtml(p.lenderName)}` : ''}</h1>
                    <span class="print-header-date">Generated ${generated}</span>
                </div>
                <div class="print-terms-grid">
                    ${terms.map(([l, v]) => `<div><span class="print-term-label">${l}</span><span class="print-term-val">${v}</span></div>`).join('')}
                </div>
            `;
        }

        const snaps = this.chartsManager.getPrintSnapshots(this.scheduleManager.currentSchedule, s, {
            baselineSchedule: this.baselineSchedule,
            mode: this.chartMode,
            showBaseline: this.showBaseline
        });
        const mainImg = document.getElementById('print-main-chart-img');
        const brkImg = document.getElementById('print-breakdown-chart-img');
        const mainCap = document.getElementById('print-main-chart-caption');
        if (mainImg && snaps.mainImg) mainImg.src = snaps.mainImg;
        if (brkImg && snaps.breakdownImg) brkImg.src = snaps.breakdownImg;
        if (mainCap) {
            mainCap.textContent = this.chartMode === 'yearly'
                ? 'Yearly breakdown'
                : this.chartMode === 'cumulative' ? 'Cumulative paid' : 'Balance over time';
        }
        const printLegend = document.getElementById('print-breakdown-legend');
        const liveLegend = document.getElementById('breakdown-legend');
        if (printLegend && liveLegend) {
            printLegend.innerHTML = liveLegend.innerHTML.replace(/\s+id="[^"]*"/g, '');
        }
    }

    cleanupPrintReport() {
        document.body.classList.remove('print-summary-only', 'print-include-schedule');
    }

    runPrint(mode) {
        document.getElementById('print-modal').close();
        document.body.classList.remove('print-summary-only', 'print-include-schedule');
        document.body.classList.add(mode === 'full' ? 'print-include-schedule' : 'print-summary-only');
        this.preparePrintReport();

        const originalTitle = document.title;
        document.title = `Loan Report - ${this.currentParams?.lenderName || 'Loan Calculator'}`;
        requestAnimationFrame(() => {
            window.print();
            setTimeout(() => {
                document.title = originalTitle;
                this.cleanupPrintReport();
            }, 500);
        });
    }

    async copyShareLink() {
        try {
            await navigator.clipboard.writeText(window.location.href);
            this.showToast('Scenario link copied', 'success');
        } catch {
            this.showToast('Copy the URL from the address bar', 'info');
        }
    }

    toggleTheme() {
        const isDark = document.documentElement.dataset.theme === 'dark';
        if (isDark) delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme = 'dark';
        try { localStorage.setItem(THEME_KEY, isDark ? 'light' : 'dark'); } catch {}
        this.syncThemeButton();
        this.refreshCharts(true);
        if (this.scenarios.length > 0) this.renderCompare();
    }

    syncThemeButton() {
        const btn = document.getElementById('theme-toggle');
        if (!btn) return;
        const isDark = document.documentElement.dataset.theme === 'dark';
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        btn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    }

    switchSection(sectionId) {
        this.closeTermPopover();
        const target = document.getElementById(sectionId);
        if (!target) return;
        document.querySelectorAll('.nav-link').forEach(l => l.classList.toggle('active', l.dataset.section === sectionId));
        document.querySelectorAll('.section').forEach(s => s.classList.toggle('active', s.id === sectionId));
        if (sectionId === 'compare' && this.scenarios.length > 0) {
            this.renderCompare();
        }
    }

    handleReset() {
        this.showModal('Reset calculator', 'Reset all loan inputs to defaults and clear extra payments?', () => {
            this.loadDefaults();
            this.extraPayments = [];
            this.scheduleManager.clearExtraPayments();
            this.scheduleManager.userSetView = false;
            this.clearErrorSummary();
            this.calculate({ silent: true, validateUI: false });
            this.showToast('Reset to defaults', 'success');
        });
    }

    handleClearExtra() {
        this.extraPayments = [];
        document.getElementById('recurring-extra').value = '';
        this.scheduleManager.clearExtraPayments();
        this.calculate({ silent: true, validateUI: false });
        this.showToast('Extra payments cleared', 'success');
    }

    showModal(title, message, onConfirm) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;
        this.modalConfirmCallback = onConfirm;
        document.getElementById('confirm-modal').showModal();
    }

    closeModal() {
        document.getElementById('confirm-modal').close();
        this.modalConfirmCallback = null;
    }

    confirmModal() {
        if (this.modalConfirmCallback) this.modalConfirmCallback();
        this.closeModal();
    }

    handleKeydown(e) {
        if (e.key === 'Enter' && e.target.closest('#loan-form') && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
            if (!e.shiftKey) {
                e.preventDefault();
                if (e.target.classList.contains('extra-payment-input')) this.handleExtraPaymentInput(e);
                else this.calculate({ validateUI: true });
            }
        }
        if (e.key === 'Escape') {
            const pop = document.getElementById('term-popover');
            if (pop && !pop.hidden) { this.closeTermPopover(); return; }
            const goalModal = document.getElementById('goal-seek-modal');
            if (goalModal?.open) { goalModal.close(); return; }
            const printModal = document.getElementById('print-modal');
            if (printModal?.open) { printModal.close(); return; }
            const modal = document.getElementById('confirm-modal');
            if (modal.open) this.closeModal();
        }
    }

    toggleTermPopover(btn) {
        const pop = document.getElementById('term-popover');
        const entry = TERM_GLOSSARY[btn.dataset.term];
        if (!pop || !entry) return;
        if (this.activeInfoBtn === btn && !pop.hidden) {
            this.closeTermPopover();
            return;
        }
        this.closeTermPopover();
        document.getElementById('term-popover-title').textContent = entry.title;
        document.getElementById('term-popover-body').textContent = entry.body;
        document.getElementById('term-popover-example').textContent = entry.example;
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        this.activeInfoBtn = btn;

        const bRect = btn.getBoundingClientRect();
        const pRect = pop.getBoundingClientRect();
        const margin = 12;
        let top = bRect.bottom + 8;
        if (top + pRect.height > window.innerHeight - margin) top = Math.max(margin, bRect.top - pRect.height - 8);
        const left = Math.min(Math.max(margin, bRect.left - pRect.width / 2 + bRect.width / 2), window.innerWidth - pRect.width - margin);
        pop.style.top = `${Math.round(top)}px`;
        pop.style.left = `${Math.round(left)}px`;
    }

    closeTermPopover() {
        const pop = document.getElementById('term-popover');
        if (pop) pop.hidden = true;
        if (this.activeInfoBtn) {
            this.activeInfoBtn.setAttribute('aria-expanded', 'false');
            this.activeInfoBtn = null;
        }
    }

    validateForm() {
        const errors = [];
        for (const id of Object.keys(FIELD_LABELS)) {
            const field = document.getElementById(id);
            if (!field) continue;
            const message = this.getFieldError(field);
            this.applyFieldError(field, message);
            if (message) errors.push({ id, label: FIELD_LABELS[id], message });
        }
        const summary = document.getElementById('form-error-summary');
        const list = document.getElementById('error-summary-list');
        if (errors.length > 0 && summary && list) {
            list.innerHTML = errors.map(err => `<li><a href="#${err.id}">${err.label}: ${err.message}</a></li>`).join('');
            summary.hidden = false;
            summary.focus();
            return false;
        }
        this.clearErrorSummary();
        return true;
    }

    clearErrorSummary() {
        const summary = document.getElementById('form-error-summary');
        const list = document.getElementById('error-summary-list');
        if (summary) summary.hidden = true;
        if (list) list.innerHTML = '';
    }

    getFieldError(field) {
        const value = field.value.trim();
        if (field.id === 'loan-amount' && (!value || parseFloat(value) <= 0)) return 'must be greater than zero';
        if (field.id === 'interest-rate') {
            const rate = parseFloat(value);
            if (value === '' || rate < 0 || rate > 100) return 'must be between 0% and 100%';
        }
        if (field.id === 'loan-period') {
            const period = parseInt(value, 10);
            if (!value || period < 1 || period > 50) return 'must be between 1 and 50 years';
        }
        if (field.id === 'start-date' && !value) return 'is required';
        if (field.id === 'recurring-extra' && value !== '' && parseFloat(value) < 0) return 'cannot be negative';
        if (field.id === 'fee-value' && value !== '') {
            const fee = parseFloat(value);
            if (fee < 0) return 'cannot be negative';
            if (document.getElementById('fee-type').value === 'pct' && fee >= 100) return 'must be below 100%';
        }
        return '';
    }

    validateField(field) {
        const message = this.getFieldError(field);
        this.applyFieldError(field, message);
        return !message;
    }

    applyFieldError(field, message) {
        const container = field.closest('.form-group') || field.parentNode;
        const errorId = `${field.id}-error`;
        const existing = document.getElementById(errorId);
        if (existing) existing.remove();

        const descTokens = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errorId);
        if (message) {
            field.classList.add('error');
            field.setAttribute('aria-invalid', 'true');
            const errorEl = document.createElement('span');
            errorEl.id = errorId;
            errorEl.className = 'field-error';
            errorEl.textContent = `${FIELD_LABELS[field.id] || 'Field'} ${message}`;
            container.appendChild(errorEl);
            descTokens.push(errorId);
        } else {
            field.classList.remove('error');
            field.removeAttribute('aria-invalid');
        }
        if (descTokens.length > 0) field.setAttribute('aria-describedby', descTokens.join(' '));
        else field.removeAttribute('aria-describedby');
    }

    clearFieldError(field) {
        this.applyFieldError(field, '');
    }

    showToast(message, type = 'info') {
        this.scheduleManager.showToast(message, type);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new LoanCalculatorApp();
});

export { LoanCalculatorApp };
