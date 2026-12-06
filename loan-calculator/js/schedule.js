/**
 * Loan Calculator - Schedule Module
 * Handles amortization table rendering, extra payment editing, filtering, and exports
 */

export class ScheduleManager {
    constructor(calculator) {
        this.calculator = calculator;
        this.currentSchedule = [];
        this.currentSummary = null;
        this.filterValue = 'all';
    }

    /**
     * Render the payment schedule table
     * @param {Array} schedule - Array of payment objects
     * @param {Object} summary - Summary object
     */
    render(schedule, summary) {
        this.currentSchedule = schedule;
        this.currentSummary = summary;
        this.applyFilter();
        this.updateFooter(summary);
    }

    /**
     * Apply current filter to schedule
     */
    applyFilter() {
        const tbody = document.getElementById('schedule-body');
        if (!tbody) return;

        let filtered = this.currentSchedule;

        switch (this.filterValue) {
            case 'with-extra':
                filtered = this.currentSchedule.filter(row => row.extraPayment > 0);
                break;
            case 'year-1':
                filtered = this.currentSchedule.filter(row => row.paymentNumber <= 60);
                break;
            case 'year-2':
                filtered = this.currentSchedule.filter(row => row.paymentNumber > 60 && row.paymentNumber <= 120);
                break;
            case 'year-3':
                filtered = this.currentSchedule.filter(row => row.paymentNumber > 120 && row.paymentNumber <= 180);
                break;
            case 'year-4':
                filtered = this.currentSchedule.filter(row => row.paymentNumber > 180 && row.paymentNumber <= 240);
                break;
            case 'year-5':
                filtered = this.currentSchedule.filter(row => row.paymentNumber > 240);
                break;
        }

        tbody.innerHTML = filtered.map((row, index) => this.createRowHTML(row, index)).join('');

        // Add event listeners for extra payment inputs
        this.attachExtraPaymentListeners();
    }

    /**
     * Create HTML for a single schedule row
     * @param {Object} row - Payment row data
     * @param {number} index - Row index
     * @returns {string} HTML string
     */
    createRowHTML(row, index) {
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
                <td>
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

    /**
     * Attach event listeners to extra payment inputs
     */
    attachExtraPaymentListeners() {
        const inputs = document.querySelectorAll('.extra-payment-input');
        inputs.forEach(input => {
            // Remove existing listeners by cloning
            const newInput = input.cloneNode(true);
            input.parentNode.replaceChild(newInput, input);

            newInput.addEventListener('change', (e) => {
                this.handleExtraPaymentChange(e);
            });

            newInput.addEventListener('blur', (e) => {
                this.handleExtraPaymentBlur(e);
            });
        });
    }

    /**
     * Handle extra payment input change
     * @param {Event} e - Change event
     */
    handleExtraPaymentChange(e) {
        const input = e.target;
        const paymentNumber = parseInt(input.dataset.paymentNumber, 10);
        const value = parseFloat(input.value) || 0;

        if (value < 0) {
            input.value = '';
            this.showToast('Extra payment cannot be negative', 'error');
            return;
        }

        // Update the visual state immediately
        if (value > 0) {
            input.classList.add('has-value');
        } else {
            input.classList.remove('has-value');
        }

        // Trigger recalculation through app
        if (window.app && typeof window.app.handleExtraPaymentChange === 'function') {
            window.app.handleExtraPaymentChange(paymentNumber, value);
        }
    }

    /**
     * Handle extra payment input blur (formatting)
     * @param {Event} e - Blur event
     */
    handleExtraPaymentBlur(e) {
        const input = e.target;
        const value = parseFloat(input.value) || 0;
        if (value > 0) {
            input.value = value.toFixed(2);
        } else {
            input.value = '';
        }
    }

    /**
     * Set filter value and re-render
     * @param {string} filter - Filter value
     */
    setFilter(filter) {
        this.filterValue = filter;
        this.applyFilter();
    }

    /**
     * Update schedule footer with summary info
     * @param {Object} summary - Summary object
     */
    updateFooter(summary) {
        const footer = document.getElementById('schedule-info');
        if (!footer) return;

        const totalPayments = summary.actualNumberOfPayments || 0;
        const totalPrincipal = summary.totalPrincipal || 0;
        const totalInterest = summary.totalInterest || 0;
        const totalExtra = summary.totalEarlyPayments || 0;

        footer.innerHTML = `
            <span>Showing ${this.getFilteredCount()} of ${this.currentSchedule.length} payments</span>
            <span>Total Principal: ${this.calculator.formatCurrency(totalPrincipal)} | Total Interest: ${this.calculator.formatCurrency(totalInterest)} | Extra Payments: ${this.calculator.formatCurrency(totalExtra)}</span>
        `;
    }

    /**
     * Get count of filtered rows
     * @returns {number} Filtered count
     */
    getFilteredCount() {
        switch (this.filterValue) {
            case 'with-extra':
                return this.currentSchedule.filter(row => row.extraPayment > 0).length;
            case 'year-1':
                return this.currentSchedule.filter(row => row.paymentNumber <= 60).length;
            case 'year-2':
                return this.currentSchedule.filter(row => row.paymentNumber > 60 && row.paymentNumber <= 120).length;
            case 'year-3':
                return this.currentSchedule.filter(row => row.paymentNumber > 120 && row.paymentNumber <= 180).length;
            case 'year-4':
                return this.currentSchedule.filter(row => row.paymentNumber > 180 && row.paymentNumber <= 240).length;
            case 'year-5':
                return this.currentSchedule.filter(row => row.paymentNumber > 240).length;
            default:
                return this.currentSchedule.length;
        }
    }

    /**
     * Export schedule to CSV
     * @param {Object} params - Loan parameters for header
     */
    exportCSV(params) {
        if (!this.currentSchedule.length) {
            this.showToast('No schedule data to export', 'error');
            return;
        }

        const headers = [
            'Pmt No.',
            'Payment Date',
            'Beginning Balance',
            'Scheduled Payment',
            'Extra Payment',
            'Total Payment',
            'Principal',
            'Interest',
            'Ending Balance'
        ];

        const rows = this.currentSchedule.map(row => [
            row.paymentNumber,
            this.calculator.formatDate(row.paymentDate),
            row.beginningBalance.toFixed(2),
            row.scheduledPayment.toFixed(2),
            row.extraPayment.toFixed(2),
            row.totalPayment.toFixed(2),
            row.principal.toFixed(2),
            row.interest.toFixed(2),
            row.endingBalance.toFixed(2)
        ]);

        // Add summary rows
        const summaryRows = [
            [],
            ['Loan Summary', '', '', '', '', '', '', '', ''],
            ['Loan Amount', '', params.loanAmount.toFixed(2), '', '', '', '', '', ''],
            ['Annual Interest Rate', '', `${params.annualInterestRate}%`, '', '', '', '', '', ''],
            ['Loan Period (Years)', '', params.loanPeriodYears, '', '', '', '', '', ''],
            ['Payments Per Year', '', params.paymentsPerYear, '', '', '', '', '', ''],
            ['Start Date', '', this.calculator.formatDate(new Date(params.startDate)), '', '', '', '', '', ''],
            ['Lender Name', '', params.lenderName || '', '', '', '', '', '', ''],
            [],
            ['Summary', '', '', '', '', '', '', '', ''],
            ['Scheduled Payment', '', this.currentSummary.scheduledPayment.toFixed(2), '', '', '', '', '', ''],
            ['Scheduled Number of Payments', '', this.currentSummary.scheduledNumberOfPayments, '', '', '', '', '', ''],
            ['Actual Number of Payments', '', this.currentSummary.actualNumberOfPayments, '', '', '', '', '', ''],
            ['Total Extra Payments', '', this.currentSummary.totalEarlyPayments.toFixed(2), '', '', '', '', '', ''],
            ['Total Interest', '', this.currentSummary.totalInterest.toFixed(2), '', '', '', '', '', '']
        ];

        const csvContent = [
            headers.join(','),
            ...rows.map(r => r.join(',')),
            ...summaryRows.map(r => r.join(','))
        ].join('\n');

        this.downloadFile(csvContent, `loan-schedule-${Date.now()}.csv`, 'text/csv');
        this.showToast('Schedule exported to CSV', 'success');
    }

    /**
     * Print the loan report
     * @param {Object} params - Loan parameters
     */
    printReport(params) {
        // Store current state
        const originalTitle = document.title;
        document.title = `Loan Report - ${params.lenderName || 'Loan Calculator'}`;

        // Trigger print
        window.print();

        // Restore title
        setTimeout(() => {
            document.title = originalTitle;
        }, 1000);
    }

    /**
     * Export to PDF (uses browser print to PDF)
     */
    exportPDF() {
        this.showToast('Use Print dialog and select "Save as PDF"', 'info');
        window.print();
    }

    /**
     * Download file helper
     * @param {string} content - File content
     * @param {string} filename - Filename
     * @param {string} mimeType - MIME type
     */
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

    /**
     * Show toast notification
     * @param {string} message - Message
     * @param {string} type - Type: success, error, info, warning
     */
    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const icons = {
            success: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
            error: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`,
            info: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`,
            warning: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`
        };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            ${icons[type] || icons.info}
            <span class="toast-message">${message}</span>
            <button class="toast-close" aria-label="Dismiss">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        `;

        toast.querySelector('.toast-close').addEventListener('click', () => {
            toast.style.animation = 'slideIn 0.2s ease reverse';
            setTimeout(() => toast.remove(), 200);
        });

        container.appendChild(toast);

        // Auto dismiss after 5 seconds
        setTimeout(() => {
            if (toast.parentNode) {
                toast.style.animation = 'slideIn 0.2s ease reverse';
                setTimeout(() => toast.remove(), 200);
            }
        }, 5000);
    }

    /**
     * Get extra payments from the table inputs
     * @returns {Array} Array of extra payment objects
     */
    getExtraPaymentsFromTable() {
        const inputs = document.querySelectorAll('.extra-payment-input');
        const extraPayments = [];

        inputs.forEach(input => {
            const paymentNumber = parseInt(input.dataset.paymentNumber, 10);
            const value = parseFloat(input.value) || 0;
            if (value > 0) {
                extraPayments.push({ paymentNumber, amount: value });
            }
        });

        return extraPayments;
    }

    /**
     * Clear all extra payments from table
     */
    clearExtraPayments() {
        const inputs = document.querySelectorAll('.extra-payment-input');
        inputs.forEach(input => {
            input.value = '';
            input.classList.remove('has-value');
        });
    }
}