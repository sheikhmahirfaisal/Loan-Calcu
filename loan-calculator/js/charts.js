/**
 * Loan Calculator - Charts Module
 * Balance (+ shaded savings wedge + crossover marker), Yearly stacked bar (click-to-filter),
 * Cumulative curves, Breakdown doughnut (with extra & fees), and Compare tab charts.
 */

let pluginsRegistered = false;

const CENTER_TEXT_PLUGIN = {
    id: 'centerText',
    afterDraw(chart) {
        const meta = chart.$centerText;
        if (!meta || !chart.chartArea) return;
        const { left, right, top, bottom } = chart.chartArea;
        const x = (left + right) / 2;
        const y = (top + bottom) / 2;
        const ctx = chart.ctx;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '500 24px "Newsreader", Georgia, serif';
        ctx.fillStyle = meta.valueColor;
        ctx.fillText(meta.value, x, y - 6);
        ctx.font = '400 12px "Source Sans 3", sans-serif';
        ctx.fillStyle = meta.labelColor;
        ctx.fillText(meta.label, x, y + 14);
        ctx.restore();
    }
};

const CROSSOVER_PLUGIN = {
    id: 'crossoverMarker',
    afterDatasetsDraw(chart) {
        const marker = chart.$crossover;
        if (!marker || !chart.chartArea || !chart.scales?.x) return;
        const xScale = chart.scales.x;
        if (marker.period < xScale.min || marker.period > xScale.max) return;
        const x = xScale.getPixelForValue(marker.period);
        const { top, bottom, left, right } = chart.chartArea;
        if (x < left || x > right) return;

        const ctx = chart.ctx;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = marker.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        const text = `Crossover #${marker.period}`;
        ctx.font = '500 11px "Source Sans 3", sans-serif';
        const tw = ctx.measureText(text).width;
        const pw = tw + 12;
        const ph = 18;
        const px = Math.min(Math.max(left, x - pw / 2), right - pw);
        const py = top - ph - 6;

        ctx.fillStyle = marker.bg;
        ctx.strokeStyle = marker.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = marker.textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
        ctx.restore();
    }
};

function ensurePlugins() {
    if (!pluginsRegistered) {
        Chart.register(CENTER_TEXT_PLUGIN, CROSSOVER_PLUGIN);
        pluginsRegistered = true;
    }
}

export class ChartsManager {
    constructor(calculator) {
        this.calculator = calculator;
        this.breakdownChart = null;
        this.mainChart = null;
        this.mainChartType = null;
        this.compareCostChart = null;
        this.compareBalanceChart = null;
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    getAreaGradient(ctx, color, topAlpha = 0.24) {
        const g = ctx.createLinearGradient(0, 0, 0, 290);
        g.addColorStop(0, this.withAlpha(color, topAlpha));
        g.addColorStop(1, this.withAlpha(color, 0.01));
        return g;
    }

    getThemeColors() {
        const cs = getComputedStyle(document.documentElement);
        const read = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
        return {
            accent: read('--accent-line', '#1e3a8a'),
            accentFill: read('--accent-fill', 'rgba(30, 58, 138, 0.12)'),
            extra: this.withAlpha(read('--accent-line', '#1e3a8a'), 0.45),
            interest: read('--interest', '#92400e'),
            fees: read('--text-muted', '#526071'),
            grid: read('--chart-grid', 'rgba(15, 23, 42, 0.08)'),
            tick: read('--chart-tick', '#526071'),
            tooltipBg: read('--chart-tooltip-bg', '#0f172a'),
            tooltipFg: read('--chart-tooltip-fg', '#f8fafc'),
            textPrimary: read('--text-primary', '#0f172a'),
            textMuted: read('--text-muted', '#526071'),
            border: read('--bg', '#f4f6fa'),
            surface: read('--primary-card-bg', '#ffffff')
        };
    }

    withAlpha(hex, alpha) {
        if (!hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) return hex;
        const full = hex.length === 4
            ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
            : hex;
        const r = parseInt(full.slice(1, 3), 16);
        const g = parseInt(full.slice(3, 5), 16);
        const b = parseInt(full.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    updateCharts(schedule, summary, { baselineSchedule = null, mode = 'balance', showBaseline = true, instant = false, onYearClick = null } = {}) {
        ensurePlugins();
        const colors = this.getThemeColors();
        this.renderMainChart(schedule, summary, { baselineSchedule, mode, showBaseline, instant, onYearClick, colors });
        this.renderBreakdownChart(summary, { instant, colors });
    }

    renderBreakdownChart(summary, { instant = false, colors = this.getThemeColors() } = {}) {
        const ctx = document.getElementById('breakdown-chart');
        if (!ctx) return;

        const regularPrincipal = summary.totalRegularPrincipal ?? Math.max(0, (summary.totalPrincipal || summary.loanAmount || 0) - (summary.totalEarlyPayments || 0));
        const extraPrincipal = summary.totalEarlyPayments || 0;
        const interest = summary.totalInterest || 0;
        const fees = summary.upfrontFee || 0;
        const totalCost = regularPrincipal + extraPrincipal + interest + fees;

        if (totalCost === 0) {
            this.clearChart('breakdown-chart');
            this.updateLegend({ regularPrincipal: 0, extraPrincipal: 0, interest: 0, fees: 0, totalCost: 0 });
            return;
        }

        this.updateLegend({ regularPrincipal, extraPrincipal, interest, fees, totalCost });
        ensurePlugins();

        const labels = ['Principal'];
        const values = [regularPrincipal];
        const bgColors = [colors.accent];

        if (extraPrincipal > 0) {
            labels.push('Extra principal');
            values.push(extraPrincipal);
            bgColors.push(colors.extra);
        }
        labels.push('Interest');
        values.push(interest);
        bgColors.push(colors.interest);
        if (fees > 0) {
            labels.push('Upfront fees');
            values.push(fees);
            bgColors.push(colors.fees);
        }

        const principalShare = (((regularPrincipal + extraPrincipal) / totalCost) * 100).toFixed(1);
        const data = {
            labels,
            datasets: [{
                data: values,
                backgroundColor: bgColors,
                borderColor: colors.border,
                borderWidth: 2,
                hoverOffset: 4
            }]
        };

        const options = {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: colors.tooltipBg,
                    titleColor: colors.tooltipFg,
                    bodyColor: colors.tooltipFg,
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: true,
                    callbacks: {
                        label: (context) => {
                            const pct = ((context.raw / totalCost) * 100).toFixed(1);
                            return `${context.label}: ${this.calculator.formatCurrency(context.raw)} (${pct}%)`;
                        }
                    }
                }
            },
            animation: {
                duration: this.reducedMotion || instant ? 0 : 220,
                easing: 'easeOutQuart'
            }
        };

        const centerText = {
            value: `${principalShare}%`,
            label: 'principal',
            valueColor: colors.textPrimary,
            labelColor: colors.textMuted
        };

        if (this.breakdownChart) {
            this.breakdownChart.data = data;
            this.breakdownChart.options = options;
            this.breakdownChart.$centerText = centerText;
            this.breakdownChart.update(this.reducedMotion || instant ? 'none' : undefined);
        } else {
            this.breakdownChart = new Chart(ctx, { type: 'doughnut', data, options });
            this.breakdownChart.$centerText = centerText;
            this.breakdownChart.update('none');
        }
    }

    updateLegend({ regularPrincipal, extraPrincipal, interest, fees, totalCost }) {
        const setText = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };
        const setHidden = (id, hidden) => {
            const el = document.getElementById(id);
            if (el) el.hidden = hidden;
        };

        if (totalCost === 0) {
            setText('legend-principal', '—');
            setText('legend-extra', '—');
            setText('legend-interest', '—');
            setText('legend-fees', '—');
            setText('legend-total', '—');
            setHidden('legend-row-extra', true);
            setHidden('legend-row-fees', true);
            return;
        }
        const pct = (v) => ((v / totalCost) * 100).toFixed(1);
        setText('legend-principal', `${this.calculator.formatCurrency(regularPrincipal)} (${pct(regularPrincipal)}%)`);
        setText('legend-extra', `${this.calculator.formatCurrency(extraPrincipal)} (${pct(extraPrincipal)}%)`);
        setText('legend-interest', `${this.calculator.formatCurrency(interest)} (${pct(interest)}%)`);
        setText('legend-fees', `${this.calculator.formatCurrency(fees)} (${pct(fees)}%)`);
        setText('legend-total', this.calculator.formatCurrency(totalCost));
        setHidden('legend-row-extra', extraPrincipal <= 0);
        setHidden('legend-row-fees', fees <= 0);
    }

    sampleSchedule(schedule, maxPoints = 60) {
        const step = Math.max(1, Math.ceil(schedule.length / maxPoints));
        let cumPrincipal = 0;
        let cumInterest = 0;
        const sampled = [];

        for (let i = 0; i < schedule.length; i++) {
            const row = schedule[i];
            cumPrincipal += row.principal;
            cumInterest += row.interest;
            if (i % step === 0 || i === schedule.length - 1) {
                sampled.push({
                    x: row.paymentNumber,
                    balance: row.endingBalance,
                    cumPrincipal,
                    cumInterest,
                    date: this.calculator.formatDate(row.paymentDate)
                });
            }
        }
        return sampled;
    }

    renderMainChart(schedule, summary, { baselineSchedule, mode, showBaseline, instant, onYearClick, colors }) {
        const ctx = document.getElementById('balance-chart');
        if (!ctx) return;

        if (!schedule.length) {
            this.clearChart('balance-chart');
            return;
        }

        const titleEl = document.getElementById('main-chart-title');
        const metaEl = document.getElementById('balance-chart-meta');
        const neededType = mode === 'yearly' ? 'bar' : 'line';

        // Destroy and recreate if switching between line and stacked bar
        if (this.mainChart && this.mainChartType !== neededType) {
            this.mainChart.destroy();
            this.mainChart = null;
        }

        if (mode === 'yearly') {
            const years = this.calculator.getYearlySummary(schedule, summary.paymentsPerYear);
            const hasExtra = years.some(y => y.extraPayment > 0);
            if (titleEl) titleEl.textContent = 'Yearly breakdown';
            if (metaEl) metaEl.textContent = 'Click any year bar to jump to that year in Payment schedule';

            const datasets = [
                {
                    label: 'Principal',
                    data: years.map(y => y.regularPrincipal),
                    backgroundColor: colors.accent,
                    borderRadius: 2
                }
            ];
            if (hasExtra) {
                datasets.push({
                    label: 'Extra principal',
                    data: years.map(y => y.extraPayment),
                    backgroundColor: colors.extra,
                    borderRadius: 2
                });
            }
            datasets.push({
                label: 'Interest',
                data: years.map(y => y.interest),
                backgroundColor: colors.interest,
                borderRadius: 2
            });

            const data = { labels: years.map(y => `Y${y.year}`), datasets };
            const options = {
                responsive: true,
                maintainAspectRatio: false,
                onClick: (_evt, elements) => {
                    if (elements.length > 0 && typeof onYearClick === 'function') {
                        onYearClick(years[elements[0].index].year);
                    }
                },
                onHover: (evt, elements) => {
                    if (evt.native?.target) {
                        evt.native.target.style.cursor = elements.length ? 'pointer' : 'default';
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        backgroundColor: colors.tooltipBg,
                        titleColor: colors.tooltipFg,
                        bodyColor: colors.tooltipFg,
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            title: (items) => {
                                const y = years[items[0]?.dataIndex];
                                return y ? `Year ${y.year} (periods ${y.startPeriod}–${y.endPeriod})` : '';
                            },
                            label: (context) => `${context.dataset.label}: ${this.calculator.formatCurrency(context.parsed.y)}`
                        }
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        border: { display: false },
                        grid: { display: false },
                        ticks: { color: colors.tick, font: { size: 12, family: '"Source Sans 3", sans-serif' } }
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        border: { display: false },
                        grid: { color: colors.grid },
                        ticks: {
                            color: colors.tick,
                            font: { size: 12, family: '"Source Sans 3", sans-serif' },
                            maxTicksLimit: 6,
                            callback: (value) => this.calculator.formatCompactCurrency(value)
                        }
                    }
                },
                animation: { duration: this.reducedMotion || instant ? 0 : 240, easing: 'easeOutQuart' }
            };

            if (this.mainChart) {
                this.mainChart.data = data;
                this.mainChart.options = options;
                this.mainChart.$crossover = null;
                this.mainChart.update(this.reducedMotion || instant ? 'none' : undefined);
            } else {
                this.mainChart = new Chart(ctx, { type: 'bar', data, options });
                this.mainChartType = 'bar';
            }
            return;
        }

        const sampled = this.sampleSchedule(schedule);
        let datasets = [];
        let baselineSampled = [];
        let showLegendColors = false;
        let crossoverMarker = null;

        if (mode === 'cumulative') {
            showLegendColors = true;
            if (titleEl) titleEl.textContent = 'Cumulative paid';
            if (metaEl) metaEl.textContent = 'Total principal vs interest paid over time';
            datasets = [
                {
                    label: 'Cumulative principal',
                    data: sampled.map(d => ({ x: d.x, y: d.cumPrincipal })),
                    borderColor: colors.accent,
                    backgroundColor: (c) => this.getAreaGradient(c.chart.ctx, colors.accent, 0.22),
                    borderWidth: 2.2,
                    fill: true,
                    tension: 0.25,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: colors.accent,
                    pointBorderColor: colors.border,
                    pointBorderWidth: 2
                },
                {
                    label: 'Cumulative interest',
                    data: sampled.map(d => ({ x: d.x, y: d.cumInterest })),
                    borderColor: colors.interest,
                    borderWidth: 2,
                    fill: false,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: colors.interest,
                    pointBorderColor: colors.border,
                    pointBorderWidth: 2
                }
            ];
        } else {
            const hasBaseline = showBaseline && Array.isArray(baselineSchedule) && baselineSchedule.length > 0;
            showLegendColors = hasBaseline;
            if (titleEl) titleEl.textContent = 'Balance over time';
            if (metaEl) {
                metaEl.textContent = hasBaseline
                    ? `${summary.actualNumberOfPayments} vs ${summary.scheduledNumberOfPayments} periods · shaded wedge shows debt wiped out`
                    : 'Remaining principal by payment period';
            }

            if (hasBaseline) {
                // Sample baseline first so accelerated curve shares matching x-positions (0 past payoff)
                // allowing fill: '-1' to shade the full wedge through the original payoff period.
                baselineSampled = this.sampleSchedule(baselineSchedule);
                const balByPeriod = new Map(schedule.map(r => [r.paymentNumber, r.endingBalance]));
                const accelAligned = baselineSampled.map(pt => ({
                    x: pt.x,
                    y: balByPeriod.has(pt.x) ? balByPeriod.get(pt.x) : 0
                }));
                datasets.push({
                    label: 'Original schedule',
                    data: baselineSampled.map(d => ({ x: d.x, y: d.balance })),
                    borderColor: colors.tick,
                    borderDash: [5, 5],
                    borderWidth: 1.5,
                    fill: false,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 3,
                    pointBackgroundColor: colors.tick
                });
                datasets.push({
                    label: 'With extra payments',
                    data: accelAligned,
                    borderColor: colors.accent,
                    backgroundColor: colors.accentFill,
                    borderWidth: 2,
                    fill: '-1',
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: colors.accent,
                    pointBorderColor: colors.border,
                    pointBorderWidth: 2
                });
            } else {
                datasets.push({
                    label: 'Remaining balance',
                    data: sampled.map(d => ({ x: d.x, y: d.balance })),
                    borderColor: colors.accent,
                    backgroundColor: (c) => this.getAreaGradient(c.chart.ctx, colors.accent, 0.22),
                    borderWidth: 2.2,
                    fill: true,
                    tension: 0.25,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: colors.accent,
                    pointBorderColor: colors.border,
                    pointBorderWidth: 2
                });
            }

            if (summary.milestones?.crossover) {
                crossoverMarker = {
                    period: summary.milestones.crossover.paymentNumber,
                    color: colors.interest,
                    bg: colors.surface,
                    textColor: colors.textPrimary
                };
            }
        }

        const options = {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: crossoverMarker ? 26 : 4 } },
            interaction: { mode: 'nearest', axis: 'x', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: colors.tooltipBg,
                    titleColor: colors.tooltipFg,
                    bodyColor: colors.tooltipFg,
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: showLegendColors,
                    callbacks: {
                        title: (items) => {
                            const x = items[0]?.parsed.x;
                            const pt = sampled.find(d => d.x === x) || baselineSampled.find(d => d.x === x);
                            return pt ? `Period ${pt.x} (${pt.date})` : `Period ${x}`;
                        },
                        label: (context) => `${context.dataset.label}: ${this.calculator.formatCurrency(context.parsed.y)}`
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    border: { display: false },
                    grid: { display: false },
                    ticks: {
                        color: colors.tick,
                        font: { size: 12, family: '"Source Sans 3", sans-serif' },
                        maxTicksLimit: 8
                    }
                },
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: colors.grid },
                    ticks: {
                        color: colors.tick,
                        font: { size: 12, family: '"Source Sans 3", sans-serif' },
                        maxTicksLimit: 6,
                        callback: (value) => this.calculator.formatCompactCurrency(value)
                    }
                }
            },
            animation: { duration: this.reducedMotion || instant ? 0 : 240, easing: 'easeOutQuart' }
        };

        if (this.mainChart) {
            this.mainChart.data = { datasets };
            this.mainChart.options = options;
            this.mainChart.$crossover = crossoverMarker;
            this.mainChart.update(this.reducedMotion || instant ? 'none' : undefined);
        } else {
            this.mainChart = new Chart(ctx, { type: 'line', data: { datasets }, options });
            this.mainChart.$crossover = crossoverMarker;
            this.mainChartType = 'line';
            this.mainChart.update('none');
        }
    }

    renderCompareCharts(results) {
        const costCtx = document.getElementById('compare-cost-chart');
        const balCtx = document.getElementById('compare-balance-chart');
        if (!costCtx || !balCtx || !results.length) return;

        ensurePlugins();
        const colors = this.getThemeColors();
        const linePalette = [colors.accent, colors.interest, colors.fees];
        const hasFees = results.some(r => r.summary.upfrontFee > 0);

        const costDatasets = [
            {
                label: 'Principal',
                data: results.map(r => r.summary.totalPrincipal),
                backgroundColor: colors.accent,
                borderRadius: 2
            },
            {
                label: 'Interest',
                data: results.map(r => r.summary.totalInterest),
                backgroundColor: colors.interest,
                borderRadius: 2
            }
        ];
        if (hasFees) {
            costDatasets.push({
                label: 'Upfront fees',
                data: results.map(r => r.summary.upfrontFee),
                backgroundColor: colors.fees,
                borderRadius: 2
            });
        }

        const costConfig = {
            type: 'bar',
            data: { labels: results.map(r => r.label), datasets: costDatasets },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, position: 'bottom', labels: { color: colors.tick, boxWidth: 10, font: { family: '"Source Sans 3", sans-serif', size: 12 } } },
                    tooltip: {
                        backgroundColor: colors.tooltipBg,
                        titleColor: colors.tooltipFg,
                        bodyColor: colors.tooltipFg,
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: { label: (ctx) => `${ctx.dataset.label}: ${this.calculator.formatCurrency(ctx.parsed.x)}` }
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        border: { display: false },
                        grid: { color: colors.grid },
                        ticks: { color: colors.tick, callback: (v) => this.calculator.formatCompactCurrency(v), maxTicksLimit: 5 }
                    },
                    y: {
                        stacked: true,
                        border: { display: false },
                        grid: { display: false },
                        ticks: { color: colors.textPrimary, font: { family: '"Source Sans 3", sans-serif', size: 12 } }
                    }
                },
                animation: { duration: this.reducedMotion ? 0 : 220 }
            }
        };

        if (this.compareCostChart) {
            this.compareCostChart.data = costConfig.data;
            this.compareCostChart.options = costConfig.options;
            this.compareCostChart.update('none');
        } else {
            this.compareCostChart = new Chart(costCtx, costConfig);
        }

        const balDatasets = results.map((r, i) => {
            const pts = this.sampleSchedule(r.schedule);
            return {
                label: r.label,
                data: pts.map(p => ({ x: p.x, y: p.balance })),
                borderColor: linePalette[i % linePalette.length],
                borderDash: i === 2 ? [5, 4] : [],
                borderWidth: 2,
                fill: false,
                tension: 0.2,
                pointRadius: 0,
                pointHoverRadius: 4
            };
        });

        const balConfig = {
            type: 'line',
            data: { datasets: balDatasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'nearest', axis: 'x', intersect: false },
                plugins: {
                    legend: { display: true, position: 'bottom', labels: { color: colors.tick, boxWidth: 12, font: { family: '"Source Sans 3", sans-serif', size: 12 } } },
                    tooltip: {
                        backgroundColor: colors.tooltipBg,
                        titleColor: colors.tooltipFg,
                        bodyColor: colors.tooltipFg,
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            title: (items) => `Period ${items[0]?.parsed.x}`,
                            label: (ctx) => `${ctx.dataset.label}: ${this.calculator.formatCurrency(ctx.parsed.y)}`
                        }
                    }
                },
                scales: {
                    x: {
                        type: 'linear',
                        border: { display: false },
                        grid: { display: false },
                        ticks: { color: colors.tick, maxTicksLimit: 8 }
                    },
                    y: {
                        beginAtZero: true,
                        border: { display: false },
                        grid: { color: colors.grid },
                        ticks: { color: colors.tick, callback: (v) => this.calculator.formatCompactCurrency(v), maxTicksLimit: 6 }
                    }
                },
                animation: { duration: this.reducedMotion ? 0 : 220 }
            }
        };

        if (this.compareBalanceChart) {
            this.compareBalanceChart.data = balConfig.data;
            this.compareBalanceChart.options = balConfig.options;
            this.compareBalanceChart.update('none');
        } else {
            this.compareBalanceChart = new Chart(balCtx, balConfig);
        }
    }

    /**
     * Render crisp light-paper PNG snapshots of both charts for PDF/print output.
     * Temporarily uses light ink colors if dark mode is active, then restores.
     */
    getPrintSnapshots(schedule, summary, opts = {}) {
        const wasDark = document.documentElement.dataset.theme === 'dark';
        if (wasDark) delete document.documentElement.dataset.theme;
        try {
            this.updateCharts(schedule, summary, { ...opts, instant: true });
            const mainImg = this.mainChart ? this.mainChart.toBase64Image('image/png', 1) : '';
            const breakdownImg = this.breakdownChart ? this.breakdownChart.toBase64Image('image/png', 1) : '';
            return { mainImg, breakdownImg };
        } finally {
            if (wasDark) {
                document.documentElement.dataset.theme = 'dark';
                this.updateCharts(schedule, summary, { ...opts, instant: true });
            }
        }
    }

    clearChart(canvasId) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return;
        if (canvasId === 'breakdown-chart' && this.breakdownChart) {
            this.breakdownChart.destroy();
            this.breakdownChart = null;
        } else if (canvasId === 'balance-chart' && this.mainChart) {
            this.mainChart.destroy();
            this.mainChart = null;
            this.mainChartType = null;
        }
        ctx.getContext('2d').clearRect(0, 0, ctx.width, ctx.height);
    }

    destroy() {
        this.clearChart('breakdown-chart');
        this.clearChart('balance-chart');
        this.compareCostChart?.destroy();
        this.compareBalanceChart?.destroy();
        this.compareCostChart = null;
        this.compareBalanceChart = null;
    }
}
