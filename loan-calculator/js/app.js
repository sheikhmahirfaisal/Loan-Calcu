/**
 * Loan Calculator - Main Application Controller
 * Coordinates all components and manages application state
 */

import { LoanCalculator } from './calculator.js';
import { ScheduleManager } from './schedule.js';
import { ChartsManager } from './charts.js';

// Make app globally accessible for schedule module callbacks
window.app = null;

class LoanCalculatorApp {
    constructor() {
        this.calculator = new LoanCalculator();
        this.scheduleManager = new ScheduleManager(this.calculator);
        this.chartsManager = new ChartsManager(this.calculator);
        this.extraPayments = [];
        this.currentParams = null;

        // Default values from Excel
        this.defaults = {
            loanAmount: 500000,
            annualInterestRate: 11.50,
            loanPeriodYears: 5,
            paymentsPerYear: 60,
            startDate: '2026-01-01',
            lenderName: 'ZZZ',
            currency: 'BDT'
        };

        this.init();
    }

    /**
     * Initialize the application
     */
    init() {
        this.bindEvents();
        this.loadDefaults();
        this.setDefaultDate();
        this.calculate(); // Initial calculation
    }

    /**
     * Bind all event listeners
     */
    bindEvents() {
        // Form submission
        const form = document.getElementById('loan-form');
        form.addEventListener('submit', (e) => this.handleSubmit(e));

        // Reset button
        document.getElementById('reset-btn').addEventListener('click', () => this.handleReset());

        // Clear extra payments
        document.getElementById('clear-extra-btn').addEventListener('click', () => this.handleClearExtra());

        // Add extra payment row
        document.getElementById('add-extra-payment').addEventListener('click', () => this.addExtraPaymentRow());

        // Currency change
        document.getElementById('currency').addEventListener('change', (e) => this.handleCurrencyChange(e));

        // Navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => this.handleNavigation(e));
        });

        // Schedule filter
        document.getElementById('schedule-filter').addEventListener('change', (e) => {
            this.scheduleManager.setFilter(e.target.value);
        });

        // Export buttons
        document.getElementById('download-csv-btn').addEventListener('click', () => {
            if (this.currentParams) {
                this.scheduleManager.exportCSV(this.currentParams);
            }
        });

        document.getElementById('print-btn').addEventListener('click', () => {
            if (this.currentParams) {
                this.scheduleManager.printReport(this.currentParams);
            }
        });

        document.getElementById('download-pdf-btn').addEventListener('click', () => {
            this.scheduleManager.exportPDF();
        });

        // Modal
        document.getElementById('modal-cancel').addEventListener('click', () => this.closeModal());
        document.getElementById('modal-confirm').addEventListener('click', () => this.confirmModal());

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeydown(e));

        // Input validation on blur
        document.querySelectorAll('#loan-form input, #loan-form select').forEach(input => {
            input.addEventListener('blur', (e) => this.validateField(e.target));
            input.addEventListener('input', (e) => this.clearFieldError(e.target));
        });
    }

    /**
     * Load default values into form
     */
    loadDefaults() {
        document.getElementById('loan-amount').value = this.defaults.loanAmount;
        document.getElementById('interest-rate').value = this.defaults.annualInterestRate;
        document.getElementById('loan-period').value = this.defaults.loanPeriodYears;
        document.getElementById('payments-per-year').value = this.defaults.paymentsPerYear;
        document.getElementById('lender-name').value = this.defaults.lenderName;
        document.getElementById('currency').value = this.defaults.currency;

        this.calculator.setCurrency(this.defaults.currency);
    }

    /**
     * Set default start date to today if not set
     */
    setDefaultDate() {
        const dateInput = document.getElementById('start-date');
        if (!dateInput.value) {
            const today = new Date();
            dateInput.value = today.toISOString().split('T')[0];
        }
    }

    /**
     * Handle form submission
     * @param {Event} e - Submit event
     */
    handleSubmit(e) {
        e.preventDefault();
        this.calculate();
    }

    /**
     * Main calculation function
     */
    calculate() {
        // Get form values
        const params = this.getFormValues();

        // Validate
        const validation = this.calculator.validateParams(params);
        if (!validation.valid) {
            this.showToast(validation.errors.join(', '), 'error');
            return;
        }

        // Store params
        this.currentParams = params;

        // Update calculator currency
        this.calculator.setCurrency(params.currency);

        // Get extra payments from schedule table if on schedule tab, or from input panel
        const extraPayments = this.getExtraPayments();

        // Generate schedule
        const { schedule, summary } = this.calculator.generateSchedule({
            ...params,
            extraPayments
        });

        // Update UI
        this.updateSummary(summary);
        this.scheduleManager.render(schedule, summary);
        this.chartsManager.updateCharts(schedule, summary);

        // Add extra payment input rows to input panel
        this.renderExtraPaymentInputs(schedule);

        // Show success
        this.showToast('Calculation complete', 'success');
    }

    /**
     * Get form values
     * @returns {Object} Form parameters
     */
    getFormValues() {
        return {
            loanAmount: parseFloat(document.getElementById('loan-amount').value) || 0,
            annualInterestRate: parseFloat(document.getElementById('interest-rate').value) || 0,
            loanPeriodYears: parseInt(document.getElementById('loan-period').value, 10) || 0,
            paymentsPerYear: parseInt(document.getElementById('payments-per-year').value, 10) || 12,
            startDate: document.getElementById('start-date').value,
            lenderName: document.getElementById('lender-name').value.trim(),
            currency: document.getElementById('currency').value
        };
    }

    /**
     * Get extra payments from both input panel and schedule table
     * @returns {Array} Extra payments
     */
    getExtraPayments() {
        // First check schedule table (more comprehensive)
        const tablePayments = this.scheduleManager.getExtraPaymentsFromTable();
        if (tablePayments.length > 0) {
            return tablePayments;
        }

        // Fallback to input panel
        return this.extraPayments;
    }

    /**
     * Update summary cards
     * @param {Object} summary - Summary data
     */
    updateSummary(summary) {
        const elements = {
            'scheduled-payment': summary.scheduledPayment,
            'scheduled-payments': summary.scheduledNumberOfPayments,
            'actual-payments': summary.actualNumberOfPayments,
            'total-early-payments': summary.totalEarlyPayments,
            'total-interest': summary.totalInterest
        };

        Object.entries(elements).forEach(([id, value]) => {
            const el = document.getElementById(id);
            if (el) {
                if (typeof value === 'number' && (id.includes('payment') || id.includes('interest') || id.includes('early'))) {
                    el.textContent = this.calculator.formatCurrency(value);
                } else {
                    el.textContent = this.calculator.formatNumber(value);
                }
            }
        });
    }

    /**
     * Render extra payment input rows in the input panel
     * @param {Array} schedule - Payment schedule
     */
    renderExtraPaymentInputs(schedule) {
        const container = document.getElementById('extra-payments-container');
        if (!container) return;

        // Only show first 12 periods with extra payments or empty rows for adding
        const displayCount = Math.min(12, schedule.length);
        const existingExtras = new Map(this.extraPayments.map(ep => [ep.paymentNumber, ep.amount]));

        container.innerHTML = '';

        for (let i = 1; i <= displayCount; i++) {
            const row = schedule.find(r => r.paymentNumber === i);
            const existingAmount = existingExtras.get(i) || (row ? row.extraPayment : 0);

            const div = document.createElement('div');
            div.className = 'extra-payment-row';
            div.innerHTML = `
                <label class="visually-hidden">Period ${i}</label>
                <select class="extra-payment-period" data-payment-number="${i}" aria-label="Payment period">
                    <option value="${i}" selected>Period ${i}</option>
                </select>
                <div class="input-with-currency" style="flex: 1;">
                    <input type="number"
                           class="extra-payment-input${existingAmount > 0 ? ' has-value' : ''}"
                           data-payment-number="${i}"
                           value="${existingAmount > 0 ? existingAmount.toFixed(2) : ''}"
                           min="0"
                           step="0.01"
                           placeholder="0.00"
                           aria-label="Extra payment for period ${i}">
                </div>
                <button type="button" class="btn btn-icon btn-remove-extra" data-payment-number="${i}" aria-label="Remove extra payment">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
            `;
            container.appendChild(div);
        }

        // Attach listeners to new inputs
        this.attachExtraPaymentInputListeners();

        // Attach remove buttons
        container.querySelectorAll('.btn-remove-extra').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const paymentNumber = parseInt(e.currentTarget.dataset.paymentNumber, 10);
                this.removeExtraPayment(paymentNumber);
            });
        });
    }

    /**
     * Attach listeners to extra payment inputs in panel
     */
    attachExtraPaymentInputListeners() {
        const inputs = document.querySelectorAll('#extra-payments-container .extra-payment-input');
        inputs.forEach(input => {
            const newInput = input.cloneNode(true);
            input.parentNode.replaceChild(newInput, input);

            newInput.addEventListener('change', (e) => {
                this.handleExtraPaymentChange(e);
            });

            newInput.addEventListener('blur', (e) => {
                const value = parseFloat(e.target.value) || 0;
                if (value > 0) {
                    e.target.value = value.toFixed(2);
                    e.target.classList.add('has-value');
                } else {
                    e.target.value = '';
                    e.target.classList.remove('has-value');
                }
            });
        });
    }

    /**
     * Handle extra payment change from input panel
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

        // Update internal storage
        this.updateExtraPayment(paymentNumber, value);

        // Recalculate
        this.calculate();
    }

    /**
     * Update extra payment in storage
     * @param {number} paymentNumber - Payment number
     * @param {number} amount - Amount
     */
    updateExtraPayment(paymentNumber, amount) {
        const index = this.extraPayments.findIndex(ep => ep.paymentNumber === paymentNumber);

        if (amount > 0) {
            if (index >= 0) {
                this.extraPayments[index].amount = amount;
            } else {
                this.extraPayments.push({ paymentNumber, amount });
            }
        } else {
            if (index >= 0) {
                this.extraPayments.splice(index, 1);
            }
        }

        // Sort by payment number
        this.extraPayments.sort((a, b) => a.paymentNumber - b.paymentNumber);
    }

    /**
     * Remove extra payment
     * @param {number} paymentNumber - Payment number
     */
    removeExtraPayment(paymentNumber) {
        this.extraPayments = this.extraPayments.filter(ep => ep.paymentNumber !== paymentNumber);
        this.calculate();
    }

    /**
     * Add extra payment row (show more periods)
     */
    addExtraPaymentRow() {
        // This could expand the input panel to show more periods
        // For now, just show a toast
        this.showToast('Edit extra payments directly in the Payment Schedule table for full control', 'info');
    }

    /**
     * Handle currency change
     * @param {Event} e - Change event
     */
    handleCurrencyChange(e) {
        this.calculator.setCurrency(e.target.value);
        if (this.currentParams) {
            this.currentParams.currency = e.target.value;
            this.updateSummary(this.scheduleManager.currentSummary);
            this.scheduleManager.applyFilter(); // Re-render with new currency
        }
    }

    /**
     * Handle navigation between sections
     * @param {Event} e - Click event
     */
    handleNavigation(e) {
        e.preventDefault();
        const link = e.currentTarget;
        const sectionId = link.dataset.section;

        // Update nav links
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        link.classList.add('active');

        // Update sections
        document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
        const targetSection = document.getElementById(sectionId);
        if (targetSection) {
            targetSection.classList.add('active');
        }
    }

    /**
     * Handle reset button
     */
    handleReset() {
        this.showModal('Reset Calculator', 'Are you sure you want to reset all inputs to defaults? This will clear all extra payments.', () => {
            this.resetForm();
        });
    }

    /**
     * Reset form to defaults
     */
    resetForm() {
        this.loadDefaults();
        this.setDefaultDate();
        this.extraPayments = [];
        this.scheduleManager.clearExtraPayments();
        this.calculate();
        this.showToast('Calculator reset to defaults', 'success');
    }

    /**
     * Handle clear extra payments
     */
    handleClearExtra() {
        this.extraPayments = [];
        this.scheduleManager.clearExtraPayments();
        this.calculate();
        this.showToast('All extra payments cleared', 'success');
    }

    /**
     * Show confirmation modal
     * @param {string} title - Modal title
     * @param {string} message - Modal message
     * @param {Function} onConfirm - Callback on confirm
     */
    showModal(title, message, onConfirm) {
        const modal = document.getElementById('confirm-modal');
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;

        // Store confirm callback
        this.modalConfirmCallback = onConfirm;

        modal.showModal();
    }

    /**
     * Close modal
     */
    closeModal() {
        const modal = document.getElementById('confirm-modal');
        modal.close();
        this.modalConfirmCallback = null;
    }

    /**
     * Confirm modal action
     */
    confirmModal() {
        if (this.modalConfirmCallback) {
            this.modalConfirmCallback();
        }
        this.closeModal();
    }

    /**
     * Handle keyboard shortcuts
     * @param {KeyboardEvent} e - Keydown event
     */
    handleKeydown(e) {
        // Enter to calculate from any input
        if (e.key === 'Enter' && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
            if (!e.shiftKey) {
                e.preventDefault();
                this.calculate();
            }
        }

        // Escape to close modal
        if (e.key === 'Escape') {
            const modal = document.getElementById('confirm-modal');
            if (modal.open) {
                this.closeModal();
            }
        }
    }

    /**
     * Validate a single field
     * @param {HTMLElement} field - Field element
     */
    validateField(field) {
        const value = field.value.trim();
        let valid = true;
        let message = '';

        switch (field.id) {
            case 'loan-amount':
                if (!value || parseFloat(value) <= 0) {
                    valid = false;
                    message = 'Loan amount must be greater than zero';
                }
                break;
            case 'interest-rate':
                const rate = parseFloat(value);
                if (value === '' || rate < 0 || rate > 100) {
                    valid = false;
                    message = 'Interest rate must be between 0% and 100%';
                }
                break;
            case 'loan-period':
                const period = parseInt(value, 10);
                if (!value || period < 1 || period > 50) {
                    valid = false;
                    message = 'Loan period must be between 1 and 50 years';
                }
                break;
            case 'start-date':
                if (!value) {
                    valid = false;
                    message = 'Start date is required';
                }
                break;
        }

        this.setFieldValidation(field, valid, message);
        return valid;
    }

    /**
     * Set field validation state
     * @param {HTMLElement} field - Field element
     * @param {boolean} valid - Whether valid
     * @param {string} message - Error message
     */
    setFieldValidation(field, valid, message) {
        // Remove existing error
        const existingError = field.parentNode.querySelector('.field-error');
        if (existingError) existingError.remove();

        field.classList.remove('error', 'valid');

        if (!valid) {
            field.classList.add('error');
            const errorEl = document.createElement('span');
            errorEl.className = 'field-error';
            errorEl.textContent = message;
            errorEl.style.cssText = 'color: var(--color-red); font-size: var(--text-xs); margin-top: var(--space-1); display: block;';
            field.parentNode.appendChild(errorEl);
        } else if (field.value) {
            field.classList.add('valid');
        }
    }

    /**
     * Clear field error on input
     * @param {HTMLElement} field - Field element
     */
    clearFieldError(field) {
        field.classList.remove('error');
        const existingError = field.parentNode.querySelector('.field-error');
        if (existingError) existingError.remove();
    }

    /**
     * Show toast notification
     * @param {string} message - Message
     * @param {string} type - Type: success, error, info, warning
     */
    showToast(message, type = 'info') {
        this.scheduleManager.showToast(message, type);
    }

    /**
     * Callback from schedule manager for extra payment changes
     * @param {number} paymentNumber - Payment number
     * @param {number} amount - Amount
     */
    handleExtraPaymentChange(paymentNumber, amount) {
        this.updateExtraPayment(paymentNumber, amount);
        this.calculate();
    }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new LoanCalculatorApp();
});

// Export for testing
export { LoanCalculatorApp };