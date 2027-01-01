/**
 * Loan Calculator - Schedule Module
 * Handles period & yearly summary rendering, inline extra editing, dynamic filtering, and exports.
 */

export class ScheduleManager {
    constructor(calculator) {
        this.calculator = calculator;
        this.currentSchedule = [];
        this.currentSummary = null;
        this.filterValue = 'all';
        this.viewMode = 'periods';
        this.userSetView = false;
    }

    render(schedule, summary) {
        this.currentSchedule = schedule;
        this.currentSummary = summary;

        // Auto-default huge schedules (>360 rows) to Yearly summary to avoid DOM lag
        if (!this.userSetView) {
            this.viewMode = schedule.length > 360 ? 'yearly' : 'periods';
            this.syncViewButtons();
        }

        this.populateYearFilter();
        this.applyFilter();
    }

    setViewMode(mode, { userInitiated = true } = {}) {
        this.viewMode = mode === 'yearly' ? 'yearly' : 'periods';
        if (userInitiated) this.userSetView = true;
        this.syncViewButtons();
        this.applyFilter();
    }

    syncViewButtons() {
        document.querySelectorAll('[data-schedule-view]').forEach(btn => {
            const active = btn.dataset.scheduleView === this.viewMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        const filter = document.getElementById('schedule-filter');
        if (filter) filter.hidden = this.viewMode === 'yearly';
    }

    populateYearFilter() {
        const select = document.getElementById('schedule-filter');
        if (!select || !this.currentSummary) return;

        const perYear = this.currentSummary.paymentsPerYear || 12;
        const years = Math.max(1, Math.ceil(this.currentSchedule.length / perYear));
        const previous = this.filterValue;

        const options = [
            '<option value="all">All payments</option>',
            '<option value="with-extra">With extra payments</option>'
        ];
        for (let y = 1; y <= years; y++) {
            options.push(`<option value="year-${y}">Year ${y}</option>`);
        }
        select.innerHTML = options.join('');

        if ([...select.options].some(o => o.value === previous)) {
            select.value = previous;
        } else {
            this.filterValue = 'all';
            select.value = 'all';
        }
    }

    getFilteredSchedule() {
        if (this.filterValue === 'with-extra') {
            return this.currentSchedule.filter(row => row.extraPayment > 0);
        }
        if (this.filterValue.startsWith('year-')) {
            const year = parseInt(this.filterValue.slice(5), 10);
            const perYear = this.currentSummary?.paymentsPerYear || 12;
            const start = (year - 1) * perYear + 1;
            const end = year * perYear;
            return this.currentSchedule.filter(row => row.paymentNumber >= start && row.paymentNumber <= end);
        }
        return this.currentSchedule;
    }

    applyFilter() {
        const thead = document.getElementById('schedule-head');
        const tbody = document.getElementById('schedule-body');
        if (!thead || !tbody) return;

        if (this.viewMode === 'yearly') {
            thead.innerHTML = `
                <tr>
                    <th scope="col">Year</th>
                    <th scope="col">Periods</th>
                    <th scope="col" class="num-col">Total payment</th>
                    <th scope="col" class="num-col">Principal</th>
                    <th scope="col" class="num-col">Extra payment</th>
                    <th scope="col" class="num-col">Interest</th>
                    <th scope="col" class="num-col">Ending balance</th>
                </tr>
            `;
            const years = this.calculator.getYearlySummary(
                this.currentSchedule,
                this.currentSummary?.paymentsPerYear || 12
            );
            tbody.innerHTML = years.map(y => `
                <tr class="yearly-row" data-year="${y.year}" tabindex="0" title="View Year ${y.year} periods">
                    <td>Year ${y.year}</td>
                    <td>${y.startPeriod}–${y.endPeriod} (${y.periodCount})</td>
                    <td class="currency-cell">${this.calculator.formatCurrency(y.totalPayment)}</td>
                    <td class="currency-cell">${this.calculator.formatCurrency(y.principal)}</td>
                    <td class="currency-cell">${this.calculator.formatCurrency(y.extraPayment)}</td>
                    <td class="currency-cell">${this.calculator.formatCurrency(y.interest)}</td>
                    <td class="currency-cell">${this.calculator.formatCurrency(y.endingBalance)}</td>
                </tr>
            `).join('');

            tbody.querySelectorAll('.yearly-row').forEach(tr => {
                const drill = () => {
                    this.filterValue = `year-${tr.dataset.year}`;
                    this.setViewMode('periods', { userInitiated: true });
                    const select = document.getElementById('schedule-filter');
                    if (select) select.value = this.filterValue;
                };
                tr.addEventListener('click', drill);
                tr.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        drill();
                    }
                });
            });
            this.updateFooter(this.currentSummary, years.length, true);
            return;
        }

        thead.innerHTML = `
            <tr>
                <th scope="col">No.</th>
                <th scope="col">Date</th>
                <th scope="col" class="num-col">Beginning balance</th>
                <th scope="col" class="num-col">Scheduled</th>
                <th scope="col" class="num-col">Extra payment</th>
                <th scope="col" class="num-col">Total payment</th>
                <th scope="col" class="num-col">Principal</th>
                <th scope="col" class="num-col">Interest</th>
                <th scope="col" class="num-col">Ending balance</th>
            </tr>
        `;

        const filtered = this.getFilteredSchedule();
        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px;font-family:var(--font-sans);">No payments match this filter</td></tr>`;
        } else {
            tbody.innerHTML = filtered.map(row => this.createRowHTML(row)).join('');
            this.attachExtraPaymentListeners();
        }
        this.updateFooter(this.currentSummary, filtered.length, false);
    }

    createRowHTML(row) {
        const classes = [];
        if (row.isFinal) classes.push('final-payment');
        if (row.extraPayment > 0) classes.push('has-extra');
        const classStr = classes.length ? ` class="${classes.join(' ')}"` : '';

        return `
            <tr${classStr} data-payment-number="${row.paymentNumber}">
                <td>${row.paymentNumber}</td>
                <td>${this.calculator.formatDate(row.paymentDate)}</td>
                <td class="currency-cell">${this.calculator.formatCurrency(row.beginningBalance)}</td>
                <td class="currency-cell">${this.calculator.formatCurrency(row.scheduledPayment)}</td>
                <td class="currency-cell">
                    <input type="number"
                           class="extra-payment-input${row.extraPayment > 0 ? ' has-value' : ''}"
                           data-payment-number="${row.paymentNumber}"
                           value="${row.extraPayment > 0 ? row.extraPayment.toFixed(2) : ''}"
                           min="0"
                           step="0.01"
                           placeholder="0.00"
                           aria-label="Extra payment for period ${row.paymentNumber}">
                </td>
                <td class="currency-cell">${this.calculator.formatCurrency(row.totalPayment)}</td>
                <td class="currency-cell">${this.calculator.formatCurrency(row.principal)}</td>
                <td class="currency-cell">${this.calculator.formatCurrency(row.interest)}</td>
                <td class="currency-cell">${this.calculator.formatCurrency(row.endingBalance)}</td>
            </tr>
        `;
    }

    attachExtraPaymentListeners() {
        document.querySelectorAll('#schedule-table .extra-payment-input').forEach(input => {
            input.addEventListener('change', (e) => this.handleExtraPaymentChange(e));
            input.addEventListener('blur', (e) => this.handleExtraPaymentBlur(e));
        });
    }

    handleExtraPaymentChange(e) {
        const input = e.target;
        const paymentNumber = parseInt(input.dataset.paymentNumber, 10);
        const value = parseFloat(input.value) || 0;

        if (value < 0) {
            input.value = '';
            this.showToast('Extra payment cannot be negative', 'error');
            return;
        }
        input.classList.toggle('has-value', value > 0);
        if (window.app && typeof window.app.handleExtraPaymentChange === 'function') {
            window.app.handleExtraPaymentChange(paymentNumber, value);
        }
    }

    handleExtraPaymentBlur(e) {
        const value = parseFloat(e.target.value) || 0;
        e.target.value = value > 0 ? value.toFixed(2) : '';
    }

    setFilter(filter) {
        this.filterValue = filter;
        const select = document.getElementById('schedule-filter');
        if (select) select.value = filter;
        this.applyFilter();
    }

    updateFooter(summary, filteredCount = this.getFilteredSchedule().length, isYearly = false) {
        const footer = document.getElementById('schedule-info');
        if (!footer || !summary) return;
        const left = isYearly
            ? `Showing ${filteredCount} loan years (${this.currentSchedule.length} payments) · click a year to expand`
            : `Showing ${filteredCount} of ${this.currentSchedule.length} payments`;

        footer.innerHTML = `
            <span>${left}</span>
            <span>Principal ${this.calculator.formatCurrency(summary.totalPrincipal || 0)} · Interest ${this.calculator.formatCurrency(summary.totalInterest || 0)} · Extra ${this.calculator.formatCurrency(summary.totalEarlyPayments || 0)}</span>
        `;
    }

    exportCSV(params) {
        if (!this.currentSchedule.length) {
            this.showToast('No schedule data to export', 'error');
            return;
        }

        const headers = [
            'Pmt No.', 'Payment Date', 'Beginning Balance', 'Scheduled Payment',
            'Extra Payment', 'Total Payment', 'Principal', 'Interest', 'Ending Balance'
        ];
        const rows = this.currentSchedule.map(row => [
            row.paymentNumber,
            `"${this.calculator.formatDate(row.paymentDate)}"`,
            row.beginningBalance.toFixed(2),
            row.scheduledPayment.toFixed(2),
            row.extraPayment.toFixed(2),
            row.totalPayment.toFixed(2),
            row.principal.toFixed(2),
            row.interest.toFixed(2),
            row.endingBalance.toFixed(2)
        ]);

        const lender = (params.lenderName || '').replace(/"/g, '""');
        const summaryRows = [
            [],
            ['Loan Summary'],
            ['Loan Amount', '', params.loanAmount.toFixed(2)],
            ['Annual Interest Rate', '', `${params.annualInterestRate}%`],
            ['Effective APR (incl. fees)', '', `${(this.currentSummary.effectiveAPR || params.annualInterestRate).toFixed(2)}%`],
            ['Upfront Fees', '', (this.currentSummary.upfrontFee || 0).toFixed(2)],
            ['Loan Period (Years)', '', params.loanPeriodYears],
            ['Payments Per Year', '', params.paymentsPerYear],
            ['Recurring Extra', '', (params.recurringExtra || 0).toFixed(2)],
            ['Start Date', '', `"${this.calculator.formatDate(new Date(params.startDate))}"`],
            ['Lender Name', '', `"${lender}"`],
            [],
            ['Scheduled Payment', '', this.currentSummary.scheduledPayment.toFixed(2)],
            ['Scheduled Number of Payments', '', this.currentSummary.scheduledNumberOfPayments],
            ['Actual Number of Payments', '', this.currentSummary.actualNumberOfPayments],
            ['Total Extra Payments', '', this.currentSummary.totalEarlyPayments.toFixed(2)],
            ['Total Interest', '', this.currentSummary.totalInterest.toFixed(2)],
            ['Total Cost', '', (this.currentSummary.totalCost || 0).toFixed(2)]
        ];

        const csvContent = [
            headers.join(','),
            ...rows.map(r => r.join(',')),
            ...summaryRows.map(r => r.join(','))
        ].join('\n');

        this.downloadFile(csvContent, `loan-schedule-${Date.now()}.csv`, 'text/csv');
        this.showToast('Schedule exported to CSV', 'success');
    }

    printReport(params) {
        const originalTitle = document.title;
        document.title = `Loan Report - ${params.lenderName || 'Loan Calculator'}`;
        window.print();
        setTimeout(() => { document.title = originalTitle; }, 1000);
    }

    exportPDF() {
        this.showToast('Select "Save as PDF" in the print dialog', 'info');
        window.print();
    }

    downloadFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const icons = {
            success: '<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
            error: '<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
            info: '<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
            warning: '<svg class="toast-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg>'
        };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            ${icons[type] || icons.info}
            <span class="toast-message">${message}</span>
            <button type="button" class="toast-close" aria-label="Dismiss">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
        `;

        const dismiss = () => {
            if (!toast.parentNode) return;
            toast.classList.add('is-leaving');
            setTimeout(() => toast.remove(), 150);
        };

        toast.querySelector('.toast-close').addEventListener('click', dismiss);
        container.appendChild(toast);
        setTimeout(dismiss, 4000);
    }

    getExtraPaymentsFromTable() {
        const extraPayments = [];
        document.querySelectorAll('#schedule-table .extra-payment-input').forEach(input => {
            const paymentNumber = parseInt(input.dataset.paymentNumber, 10);
            const value = parseFloat(input.value) || 0;
            if (value > 0) extraPayments.push({ paymentNumber, amount: value });
        });
        return extraPayments;
    }

    clearExtraPayments() {
        document.querySelectorAll('#schedule-table .extra-payment-input').forEach(input => {
            input.value = '';
            input.classList.remove('has-value');
        });
    }
}
