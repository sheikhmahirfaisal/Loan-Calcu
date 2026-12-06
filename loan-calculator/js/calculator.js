/**
 * Loan Calculator - Core Calculation Engine
 * Implements standard amortization formulas matching Excel's PMT function
 */

export class LoanCalculator {
    constructor() {
        this.currencySymbols = {
            BDT: '৳',
            USD: '$',
            EUR: '€',
            GBP: '£',
            INR: '₹'
        };
        this.currency = 'BDT';
    }

    /**
     * Set currency for formatting
     */
    setCurrency(currency) {
        this.currency = currency;
    }

    /**
     * Get currency symbol
     */
    getCurrencySymbol() {
        return this.currencySymbols[this.currency] || this.currencySymbols.BDT;
    }

    /**
     * Calculate periodic interest rate
     * @param {number} annualRate - Annual interest rate as percentage (e.g., 11.50)
     * @param {number} paymentsPerYear - Number of payments per year
     * @returns {number} Periodic interest rate as decimal
     */
    calculatePeriodicRate(annualRate, paymentsPerYear) {
        return (annualRate / 100) / paymentsPerYear;
    }

    /**
     * Calculate total number of scheduled payments
     * @param {number} loanPeriodYears - Loan period in years
     * @param {number} paymentsPerYear - Number of payments per year
     * @returns {number} Total scheduled payments
     */
    calculateTotalPayments(loanPeriodYears, paymentsPerYear) {
        return Math.round(loanPeriodYears * paymentsPerYear);
    }

    /**
     * Calculate scheduled payment using PMT formula
     * PMT = P * r * (1+r)^n / ((1+r)^n - 1)
     * @param {number} principal - Loan amount
     * @param {number} periodicRate - Periodic interest rate as decimal
     * @param {number} totalPayments - Total number of payments
     * @returns {number} Scheduled payment amount (positive)
     */
    calculateScheduledPayment(principal, periodicRate, totalPayments) {
        // Handle zero interest rate
        if (periodicRate === 0) {
            return principal / totalPayments;
        }

        const factor = Math.pow(1 + periodicRate, totalPayments);
        const payment = principal * periodicRate * factor / (factor - 1);
        return Math.abs(payment);
    }

    /**
     * Generate complete amortization schedule
     * @param {Object} params - Loan parameters
     * @returns {Object} Complete schedule with summary
     */
    generateSchedule(params) {
        const {
            loanAmount,
            annualInterestRate,
            loanPeriodYears,
            paymentsPerYear,
            startDate,
            lenderName,
            extraPayments = []
        } = params;

        // Calculate base values
        const periodicRate = this.calculatePeriodicRate(annualInterestRate, paymentsPerYear);
        const totalScheduledPayments = this.calculateTotalPayments(loanPeriodYears, paymentsPerYear);
        const scheduledPayment = this.calculateScheduledPayment(loanAmount, periodicRate, totalScheduledPayments);

        // Convert extra payments to a map for quick lookup
        const extraPaymentMap = new Map();
        extraPayments.forEach(ep => {
            if (ep.paymentNumber > 0 && ep.amount > 0) {
                extraPaymentMap.set(ep.paymentNumber, ep.amount);
            }
        });

        // Generate schedule rows
        const schedule = [];
        let beginningBalance = loanAmount;
        let totalInterest = 0;
        let totalPrincipal = 0;
        let totalExtraPayments = 0;
        let actualPayments = 0;

        const start = new Date(startDate);
        // Ensure we're working with the start date correctly
        const baseDate = new Date(start.getFullYear(), start.getMonth(), start.getDate());

        for (let period = 1; period <= totalScheduledPayments; period++) {
            // Stop if loan is paid off
            if (beginningBalance <= 0) {
                break;
            }

            // Calculate payment date - add appropriate interval
            const paymentDate = this.calculatePaymentDate(baseDate, period - 1, paymentsPerYear);

            // Calculate interest for this period
            const interest = beginningBalance * periodicRate;

            // Determine scheduled payment (adjust for final payment)
            let currentScheduledPayment = scheduledPayment;
            let extraPayment = extraPaymentMap.get(period) || 0;

            // Calculate total payment
            let totalPayment = currentScheduledPayment + extraPayment;

            // Calculate principal
            let principal = totalPayment - interest;

            // Ensure we don't overpay
            if (principal > beginningBalance) {
                principal = beginningBalance;
                totalPayment = principal + interest;
                extraPayment = totalPayment - currentScheduledPayment;
                if (extraPayment < 0) extraPayment = 0;
            }

            const endingBalance = beginningBalance - principal;

            // Track totals
            totalInterest += interest;
            totalPrincipal += principal;
            totalExtraPayments += extraPayment;
            actualPayments++;

            // Store row data
            schedule.push({
                paymentNumber: period,
                paymentDate: paymentDate,
                beginningBalance: beginningBalance,
                scheduledPayment: currentScheduledPayment,
                extraPayment: extraPayment,
                totalPayment: totalPayment,
                principal: principal,
                interest: interest,
                endingBalance: Math.max(0, endingBalance),
                isFinal: endingBalance <= 0.005 // Consider paid off if less than half cent
            });

            beginningBalance = endingBalance;

            // If loan is paid off, stop
            if (endingBalance <= 0.005) {
                break;
            }
        }

        // Handle case where extra payments cause early payoff before scheduled periods
        // The loop above handles this by breaking when balance <= 0

        const summary = {
            scheduledPayment: scheduledPayment,
            scheduledNumberOfPayments: totalScheduledPayments,
            actualNumberOfPayments: actualPayments,
            totalEarlyPayments: totalExtraPayments,
            totalInterest: totalInterest,
            totalPrincipal: totalPrincipal,
            loanAmount: loanAmount
        };

        return { schedule, summary };
    }

    /**
     * Calculate payment date based on frequency
     * @param {Date} baseDate - Start date
     * @param {number} periodIndex - Zero-based period index
     * @param {number} paymentsPerYear - Payments per year
     * @returns {Date} Payment date
     */
    calculatePaymentDate(baseDate, periodIndex, paymentsPerYear) {
        const date = new Date(baseDate);

        if (paymentsPerYear === 12) {
            // Monthly
            date.setMonth(date.getMonth() + periodIndex);
        } else if (paymentsPerYear === 24) {
            // Semi-monthly (twice a month)
            const months = Math.floor(periodIndex / 2);
            const halfMonth = periodIndex % 2;
            date.setMonth(date.getMonth() + months);
            if (halfMonth === 1) {
                // Move to ~15th of month
                if (date.getDate() <= 15) {
                    date.setDate(15);
                } else {
                    date.setMonth(date.getMonth() + 1);
                    date.setDate(1);
                }
            }
        } else if (paymentsPerYear === 26) {
            // Bi-weekly (every 2 weeks)
            date.setDate(date.getDate() + periodIndex * 14);
        } else if (paymentsPerYear === 52) {
            // Weekly
            date.setDate(date.getDate() + periodIndex * 7);
        } else if (paymentsPerYear === 60) {
            // Custom - every ~6 days (5 years = 60 payments = ~30 days per payment for 5 years? No)
            // Actually 5 years * 60 = 300 payments over ~1826 days = ~6.09 days per payment
            // But the Excel data shows irregular dates, let's use a simple approach
            // 60 payments per year = roughly every 6.08 days
            const daysPerPayment = 365.25 / paymentsPerYear;
            date.setDate(date.getDate() + Math.round(periodIndex * daysPerPayment));
        } else {
            // Default: distribute evenly across year
            const daysPerPayment = 365.25 / paymentsPerYear;
            date.setDate(date.getDate() + Math.round(periodIndex * daysPerPayment));
        }

        return date;
    }

    /**
     * Format number as currency
     * @param {number} value - Value to format
     * @param {boolean} showSymbol - Whether to show currency symbol
     * @returns {string} Formatted currency string
     */
    formatCurrency(value, showSymbol = true) {
        const symbol = showSymbol ? this.getCurrencySymbol() : '';
        const absValue = Math.abs(value);
        const formatted = absValue.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        const sign = value < 0 ? '-' : '';
        return `${sign}${symbol}${formatted}`;
    }

    /**
     * Format number with commas
     * @param {number} value - Value to format
     * @returns {string} Formatted number
     */
    formatNumber(value) {
        return value.toLocaleString(undefined, {
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        });
    }

    /**
     * Format date for display
     * @param {Date} date - Date to format
     * @returns {string} Formatted date string
     */
    formatDate(date) {
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }

    /**
     * Validate loan parameters
     * @param {Object} params - Loan parameters
     * @returns {Object} Validation result { valid: boolean, errors: string[] }
     */
    validateParams(params) {
        const errors = [];

        if (!params.loanAmount || params.loanAmount <= 0) {
            errors.push('Loan amount must be greater than zero');
        }

        if (params.annualInterestRate < 0 || params.annualInterestRate > 100) {
            errors.push('Interest rate must be between 0% and 100%');
        }

        if (!params.loanPeriodYears || params.loanPeriodYears < 1 || params.loanPeriodYears > 50) {
            errors.push('Loan period must be between 1 and 50 years');
        }

        if (!params.paymentsPerYear || params.paymentsPerYear < 1 || params.paymentsPerYear > 365) {
            errors.push('Payments per year must be between 1 and 365');
        }

        if (!params.startDate) {
            errors.push('Start date is required');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

/**
 * Calculate PMT function compatible with Excel
 * @param {number} rate - Interest rate per period
 * @param {number} nper - Total number of payment periods
 * @param {number} pv - Present value (loan amount)
 * @param {number} fv - Future value (default 0)
 * @param {number} type - Payment timing (0 = end of period, 1 = beginning)
 * @returns {number} Payment amount
 */
export function PMT(rate, nper, pv, fv = 0, type = 0) {
    if (rate === 0) {
        return -(pv + fv) / nper;
    }

    const factor = Math.pow(1 + rate, nper);
    const payment = (pv * rate * factor + fv * rate) / (factor - 1);

    if (type === 1) {
        return payment / (1 + rate);
    }

    return payment;
}

/**
 * Calculate IPMT (interest portion of payment)
 * @param {number} rate - Interest rate per period
 * @param {number} per - Period number
 * @param {number} nper - Total number of payment periods
 * @param {number} pv - Present value
 * @param {number} fv - Future value
 * @param {number} type - Payment timing
 * @returns {number} Interest portion
 */
export function IPMT(rate, per, nper, pv, fv = 0, type = 0) {
    const payment = PMT(rate, nper, pv, fv, type);
    let balance = pv;

    for (let i = 1; i < per; i++) {
        const interest = balance * rate;
        const principal = payment - interest;
        balance -= principal;
    }

    return balance * rate;
}

/**
 * Calculate PPMT (principal portion of payment)
 * @param {number} rate - Interest rate per period
 * @param {number} per - Period number
 * @param {number} nper - Total number of payment periods
 * @param {number} pv - Present value
 * @param {number} fv - Future value
 * @param {number} type - Payment timing
 * @returns {number} Principal portion
 */
export function PPMT(rate, per, nper, pv, fv = 0, type = 0) {
    const payment = PMT(rate, nper, pv, fv, type);
    const interest = IPMT(rate, per, nper, pv, fv, type);
    return payment - interest;
}