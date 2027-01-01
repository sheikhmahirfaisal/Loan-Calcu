/**
 * Loan Calculator - Core Calculation Engine
 * Implements Excel-compatible amortization (PMT, IPMT, PPMT), milestones,
 * upfront fees / effective APR (IRR), goal-seek solvers, and Lakh/Crore formatting.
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

    setCurrency(currency) {
        this.currency = currency;
    }

    getCurrencySymbol() {
        return this.currencySymbols[this.currency] || this.currencySymbols.BDT;
    }

    isSouthAsianCurrency() {
        return this.currency === 'BDT' || this.currency === 'INR';
    }

    getLocale() {
        return this.isSouthAsianCurrency() ? 'en-IN' : undefined;
    }

    calculatePeriodicRate(annualRate, paymentsPerYear) {
        return (annualRate / 100) / paymentsPerYear;
    }

    calculateTotalPayments(loanPeriodYears, paymentsPerYear) {
        return Math.round(loanPeriodYears * paymentsPerYear);
    }

    calculateScheduledPayment(principal, periodicRate, totalPayments) {
        if (periodicRate === 0) {
            return principal / totalPayments;
        }
        const factor = Math.pow(1 + periodicRate, totalPayments);
        return Math.abs(principal * periodicRate * factor / (factor - 1));
    }

    calculateUpfrontFee(loanAmount, feeType = 'flat', feeValue = 0) {
        const val = Math.max(0, Number(feeValue) || 0);
        if (val === 0) return 0;
        return feeType === 'pct' ? (loanAmount * val) / 100 : val;
    }

    /**
     * Solve annualized nominal APR (%) including upfront fees via Newton-Raphson + bisection fallback.
     * Net proceeds received at t=0: loanAmount - upfrontFee.
     */
    calculateEffectiveAPR(netProceeds, cashFlows, paymentsPerYear, nominalAnnualRate = 0) {
        if (!cashFlows.length || netProceeds <= 0) return nominalAnnualRate;

        const npv = (r) => {
            let sum = -netProceeds;
            let discount = 1 + r;
            for (let i = 0; i < cashFlows.length; i++) {
                sum += cashFlows[i] / discount;
                discount *= (1 + r);
            }
            return sum;
        };

        const dNpv = (r) => {
            let sum = 0;
            let discount = Math.pow(1 + r, 2);
            for (let i = 0; i < cashFlows.length; i++) {
                sum -= (i + 1) * cashFlows[i] / discount;
                discount *= (1 + r);
            }
            return sum;
        };

        let r = Math.max(0, (nominalAnnualRate / 100) / paymentsPerYear);
        for (let iter = 0; iter < 40; iter++) {
            const f = npv(r);
            if (Math.abs(f) < 1e-6) return r * paymentsPerYear * 100;
            const df = dNpv(r);
            if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
            const next = r - f / df;
            if (!Number.isFinite(next) || next <= -0.99 || next > 5) break;
            if (Math.abs(next - r) < 1e-10) return next * paymentsPerYear * 100;
            r = next;
        }

        // Bisection fallback for extreme fee/rate combinations
        let lo = 0;
        let hi = 1;
        while (npv(hi) > 0 && hi < 64) hi *= 2;
        if (npv(lo) < 0) return 0;
        for (let iter = 0; iter < 80; iter++) {
            const mid = (lo + hi) / 2;
            const f = npv(mid);
            if (Math.abs(f) < 1e-6 || (hi - lo) < 1e-10) return mid * paymentsPerYear * 100;
            if (f > 0) lo = mid;
            else hi = mid;
        }
        return ((lo + hi) / 2) * paymentsPerYear * 100;
    }

    /**
     * Generate complete amortization schedule with milestones and effective APR.
     */
    generateSchedule(params) {
        const {
            loanAmount,
            annualInterestRate,
            loanPeriodYears,
            paymentsPerYear,
            startDate,
            extraPayments = [],
            recurringExtra = 0,
            feeType = 'flat',
            feeValue = 0
        } = params;

        const periodicRate = this.calculatePeriodicRate(annualInterestRate, paymentsPerYear);
        const totalScheduledPayments = this.calculateTotalPayments(loanPeriodYears, paymentsPerYear);
        const scheduledPayment = this.calculateScheduledPayment(loanAmount, periodicRate, totalScheduledPayments);
        const upfrontFee = this.calculateUpfrontFee(loanAmount, feeType, feeValue);

        const extraPaymentMap = new Map();
        extraPayments.forEach(ep => {
            if (ep.paymentNumber > 0 && ep.amount >= 0) {
                extraPaymentMap.set(ep.paymentNumber, ep.amount);
            }
        });
        const baseRecurring = Math.max(0, recurringExtra || 0);

        const schedule = [];
        const cashFlows = [];
        let beginningBalance = loanAmount;
        let totalInterest = 0;
        let totalPrincipal = 0;
        let totalRegularPrincipal = 0;
        let totalExtraPayments = 0;
        let actualPayments = 0;
        let crossover = null;
        let halfBalance = null;

        const start = new Date(startDate);
        const baseDate = new Date(start.getFullYear(), start.getMonth(), start.getDate());

        for (let period = 1; period <= totalScheduledPayments; period++) {
            if (beginningBalance <= 0) break;

            const paymentDate = this.calculatePaymentDate(baseDate, period - 1, paymentsPerYear);
            const interest = beginningBalance * periodicRate;
            const currentScheduledPayment = scheduledPayment;
            let extraPayment = extraPaymentMap.has(period) ? extraPaymentMap.get(period) : baseRecurring;
            let totalPayment = currentScheduledPayment + extraPayment;
            let principal = totalPayment - interest;

            if (principal > beginningBalance) {
                principal = beginningBalance;
                totalPayment = principal + interest;
                extraPayment = Math.max(0, totalPayment - currentScheduledPayment);
            }

            const regularPrincipal = Math.max(0, principal - extraPayment);
            const endingBalance = Math.max(0, beginningBalance - principal);

            totalInterest += interest;
            totalPrincipal += principal;
            totalRegularPrincipal += regularPrincipal;
            totalExtraPayments += extraPayment;
            actualPayments++;
            cashFlows.push(totalPayment);

            if (!crossover && principal > interest) {
                crossover = { paymentNumber: period, paymentDate };
            }
            if (!halfBalance && endingBalance <= loanAmount * 0.5) {
                halfBalance = { paymentNumber: period, paymentDate };
            }

            schedule.push({
                paymentNumber: period,
                paymentDate,
                beginningBalance,
                scheduledPayment: currentScheduledPayment,
                extraPayment,
                totalPayment,
                principal,
                regularPrincipal,
                interest,
                endingBalance,
                isFinal: endingBalance <= 0.005
            });

            beginningBalance = endingBalance;
            if (endingBalance <= 0.005) break;
        }

        // Compute 50% total interest milestone once totalInterest is known
        let halfInterest = null;
        if (totalInterest > 0) {
            let cumInterest = 0;
            const target = totalInterest * 0.5;
            for (const row of schedule) {
                cumInterest += row.interest;
                if (cumInterest >= target) {
                    halfInterest = { paymentNumber: row.paymentNumber, paymentDate: row.paymentDate };
                    break;
                }
            }
        }

        const effectiveAPR = upfrontFee > 0 && upfrontFee < loanAmount
            ? this.calculateEffectiveAPR(loanAmount - upfrontFee, cashFlows, paymentsPerYear, annualInterestRate)
            : annualInterestRate;

        const summary = {
            scheduledPayment,
            scheduledNumberOfPayments: totalScheduledPayments,
            actualNumberOfPayments: actualPayments,
            totalEarlyPayments: totalExtraPayments,
            totalRegularPrincipal,
            totalInterest,
            totalPrincipal,
            upfrontFee,
            totalCost: totalPrincipal + totalInterest + upfrontFee,
            effectiveAPR,
            loanAmount,
            paymentsPerYear,
            recurringExtra: baseRecurring,
            payoffDate: schedule.length ? schedule[schedule.length - 1].paymentDate : null,
            milestones: { crossover, halfInterest, halfBalance }
        };

        return { schedule, summary };
    }

    /**
     * Aggregate a period schedule into one row per loan year.
     */
    getYearlySummary(schedule, paymentsPerYear) {
        const perYear = paymentsPerYear || 12;
        const map = new Map();

        for (const row of schedule) {
            const year = Math.floor((row.paymentNumber - 1) / perYear) + 1;
            let bucket = map.get(year);
            if (!bucket) {
                bucket = {
                    year,
                    startPeriod: row.paymentNumber,
                    endPeriod: row.paymentNumber,
                    startDate: row.paymentDate,
                    endDate: row.paymentDate,
                    periodCount: 0,
                    totalPayment: 0,
                    principal: 0,
                    regularPrincipal: 0,
                    extraPayment: 0,
                    interest: 0,
                    endingBalance: row.endingBalance
                };
                map.set(year, bucket);
            }
            bucket.endPeriod = row.paymentNumber;
            bucket.endDate = row.paymentDate;
            bucket.periodCount += 1;
            bucket.totalPayment += row.totalPayment;
            bucket.principal += row.principal;
            bucket.regularPrincipal += row.regularPrincipal ?? Math.max(0, row.principal - row.extraPayment);
            bucket.extraPayment += row.extraPayment;
            bucket.interest += row.interest;
            bucket.endingBalance = row.endingBalance;
        }
        return [...map.values()];
    }

    /**
     * Binary-search the recurring extra payment per period needed to pay off within targetPeriods.
     */
    solveExtraForPeriods(params, targetPeriods) {
        const totalScheduled = this.calculateTotalPayments(params.loanPeriodYears, params.paymentsPerYear);
        const clampedTarget = Math.max(1, Math.min(totalScheduled, Math.floor(targetPeriods)));
        const base = this.generateSchedule({ ...params, recurringExtra: 0, extraPayments: [] });

        if (clampedTarget >= base.summary.actualNumberOfPayments) {
            return {
                recurringExtra: 0,
                actualPeriods: base.summary.actualNumberOfPayments,
                payoffDate: base.summary.payoffDate,
                totalInterest: base.summary.totalInterest,
                interestSaved: 0
            };
        }

        let lo = 0;
        let hi = params.loanAmount;
        let best = null;

        for (let iter = 0; iter < 48; iter++) {
            const mid = (lo + hi) / 2;
            const trial = this.generateSchedule({ ...params, recurringExtra: mid, extraPayments: [] });
            if (trial.summary.actualNumberOfPayments <= clampedTarget) {
                best = { mid, summary: trial.summary };
                hi = mid;
            } else {
                lo = mid;
            }
            if (hi - lo < 0.01) break;
        }

        if (!best) return null;
        const recurringExtra = Math.ceil(best.mid * 100) / 100;
        const finalRun = this.generateSchedule({ ...params, recurringExtra, extraPayments: [] });
        return {
            recurringExtra,
            actualPeriods: finalRun.summary.actualNumberOfPayments,
            payoffDate: finalRun.summary.payoffDate,
            totalInterest: finalRun.summary.totalInterest,
            interestSaved: Math.max(0, base.summary.totalInterest - finalRun.summary.totalInterest)
        };
    }

    /**
     * Solve recurring extra payment needed to pay off on or before targetDateStr (YYYY-MM-DD).
     */
    solveExtraForDate(params, targetDateStr) {
        if (!targetDateStr || !params.startDate) return null;
        const targetDate = new Date(targetDateStr);
        targetDate.setHours(23, 59, 59, 999);
        const start = new Date(params.startDate);
        const baseDate = new Date(start.getFullYear(), start.getMonth(), start.getDate());
        const totalScheduled = this.calculateTotalPayments(params.loanPeriodYears, params.paymentsPerYear);

        let targetPeriods = 0;
        for (let p = 1; p <= totalScheduled; p++) {
            const d = this.calculatePaymentDate(baseDate, p - 1, params.paymentsPerYear);
            if (d <= targetDate) targetPeriods = p;
            else break;
        }
        if (targetPeriods < 1) return null;
        return this.solveExtraForPeriods(params, targetPeriods);
    }

    /**
     * Closed-form maximum loan principal (PV) affordable for a target payment per period.
     */
    solveMaxPrincipal(targetPayment, annualInterestRate, loanPeriodYears, paymentsPerYear) {
        const payment = Math.max(0, Number(targetPayment) || 0);
        const totalPayments = this.calculateTotalPayments(loanPeriodYears, paymentsPerYear);
        if (payment === 0 || totalPayments <= 0) return 0;

        const r = this.calculatePeriodicRate(annualInterestRate, paymentsPerYear);
        if (r === 0) return payment * totalPayments;
        return payment * (1 - Math.pow(1 + r, -totalPayments)) / r;
    }

    calculatePaymentDate(baseDate, periodIndex, paymentsPerYear) {
        const date = new Date(baseDate);
        if (paymentsPerYear === 12) {
            date.setMonth(date.getMonth() + periodIndex);
        } else if (paymentsPerYear === 24) {
            const months = Math.floor(periodIndex / 2);
            const halfMonth = periodIndex % 2;
            date.setMonth(date.getMonth() + months);
            if (halfMonth === 1) {
                if (date.getDate() <= 15) {
                    date.setDate(15);
                } else {
                    date.setMonth(date.getMonth() + 1);
                    date.setDate(1);
                }
            }
        } else if (paymentsPerYear === 26) {
            date.setDate(date.getDate() + periodIndex * 14);
        } else if (paymentsPerYear === 52) {
            date.setDate(date.getDate() + periodIndex * 7);
        } else {
            const daysPerPayment = 365.25 / paymentsPerYear;
            date.setDate(date.getDate() + Math.round(periodIndex * daysPerPayment));
        }
        return date;
    }

    formatCurrency(value, showSymbol = true) {
        const symbol = showSymbol ? this.getCurrencySymbol() : '';
        const absValue = Math.abs(value);
        const formatted = absValue.toLocaleString(this.getLocale(), {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
        const sign = value < 0 ? '-' : '';
        return `${sign}${symbol}${formatted}`;
    }

    /**
     * Format currency compactly for chart ticks and pills.
     * BDT/INR use K / L / Cr; USD/EUR/GBP use Western K / M / B.
     */
    formatCompactCurrency(value) {
        const symbol = this.getCurrencySymbol();
        const sign = value < 0 ? '-' : '';
        const abs = Math.abs(value);
        if (abs === 0) return `${symbol}0`;

        if (this.isSouthAsianCurrency()) {
            const trim = (n) => Number(n.toFixed(1)).toString();
            if (abs >= 1e7) return `${sign}${symbol}${trim(abs / 1e7)}Cr`;
            if (abs >= 1e5) return `${sign}${symbol}${trim(abs / 1e5)}L`;
            if (abs >= 1e3) return `${sign}${symbol}${trim(abs / 1e3)}K`;
            return `${sign}${symbol}${Math.round(abs)}`;
        }

        const formatted = new Intl.NumberFormat('en-US', {
            notation: 'compact',
            maximumFractionDigits: abs >= 1e6 ? 1 : 0
        }).format(abs);
        return `${sign}${symbol}${formatted}`;
    }

    formatNumber(value) {
        return value.toLocaleString(this.getLocale(), {
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        });
    }

    formatDate(date) {
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }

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
        if (params.recurringExtra < 0) {
            errors.push('Recurring extra payment cannot be negative');
        }
        if ((params.feeValue || 0) < 0) {
            errors.push('Upfront fee cannot be negative');
        }
        if (params.feeType === 'pct' && (params.feeValue || 0) >= 100) {
            errors.push('Percentage fee must be below 100%');
        }
        return { valid: errors.length === 0, errors };
    }
}

export function PMT(rate, nper, pv, fv = 0, type = 0) {
    if (rate === 0) return -(pv + fv) / nper;
    const factor = Math.pow(1 + rate, nper);
    const payment = (pv * rate * factor + fv * rate) / (factor - 1);
    return type === 1 ? payment / (1 + rate) : payment;
}

export function IPMT(rate, per, nper, pv, fv = 0, type = 0) {
    const payment = PMT(rate, nper, pv, fv, type);
    let balance = pv;
    for (let i = 1; i < per; i++) {
        balance -= payment - balance * rate;
    }
    return balance * rate;
}

export function PPMT(rate, per, nper, pv, fv = 0, type = 0) {
    return PMT(rate, nper, pv, fv, type) - IPMT(rate, per, nper, pv, fv, type);
}
