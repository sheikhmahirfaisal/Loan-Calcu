/**
 * Loan Calculator - Charts Module
 * Uses Chart.js for payment breakdown and loan balance visualizations
 */

export class ChartsManager {
    constructor(calculator) {
        this.calculator = calculator;
        this.breakdownChart = null;
        this.balanceChart = null;
        this.colors = {
            primary: '#10B981',
            secondary: '#EF4444',
            accent: '#F59E0B',
            info: '#3B82F6',
            gray: '#9CA3AF'
        };
    }

    /**
     * Initialize or update charts
     * @param {Array} schedule - Payment schedule
     * @param {Object} summary - Loan summary
     */
    updateCharts(schedule, summary) {
        this.renderBreakdownChart(summary);
        this.renderBalanceChart(schedule);
    }

    /**
     * Render payment breakdown doughnut chart
     * @param {Object} summary - Loan summary
     */
    renderBreakdownChart(summary) {
        const ctx = document.getElementById('breakdown-chart');
        if (!ctx) return;

        const totalPrincipal = summary.totalPrincipal || summary.loanAmount || 0;
        const totalInterest = summary.totalInterest || 0;
        const totalPaid = totalPrincipal + totalInterest;

        if (totalPaid === 0) {
            this.clearChart('breakdown-chart');
            return;
        }

        const principalPercent = ((totalPrincipal / totalPaid) * 100).toFixed(1);
        const interestPercent = ((totalInterest / totalPaid) * 100).toFixed(1);

        const data = {
            labels: ['Principal', 'Interest'],
            datasets: [{
                data: [totalPrincipal, totalInterest],
                backgroundColor: [
                    this.colors.primary,
                    this.colors.secondary
                ],
                borderWidth: 0,
                hoverOffset: 8
            }]
        };

        const options = {
            responsive: true,
            maintainAspectRatio: true,
            cutout: '70%',
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: true,
                    backgroundColor: '#1F2937',
                    titleColor: '#FFFFFF',
                    bodyColor: '#FFFFFF',
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        label: (context) => {
                            const value = context.raw;
                            const percent = ((value / totalPaid) * 100).toFixed(1);
                            return `${context.label}: ${this.calculator.formatCurrency(value)} (${percent}%)`;
                        }
                    }
                }
            },
            animation: {
                animateRotate: true,
                animateScale: true,
                duration: 800,
                easing: 'easeOutQuart'
            }
        };

        if (this.breakdownChart) {
            this.breakdownChart.data = data;
            this.breakdownChart.update();
        } else {
            this.breakdownChart = new Chart(ctx, {
                type: 'doughnut',
                data: data,
                options: options
            });
        }

        // Update center text if we add a custom plugin
        this.updateBreakdownCenterText(totalPaid, principalPercent, interestPercent);
    }

    /**
     * Update center text of doughnut chart
     */
    updateBreakdownCenterText(totalPaid, principalPercent, interestPercent) {
        // We'll use a custom plugin for center text
        if (!this.breakdownChart) return;

        const plugin = {
            id: 'centerText',
            afterDraw: (chart) => {
                const { ctx, chartArea: { left, right, top, bottom } } = chart;
                const centerX = (left + right) / 2;
                const centerY = (top + bottom) / 2;

                ctx.save();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';

                // Total label
                ctx.font = '500 12px Inter, sans-serif';
                ctx.fillStyle = '#6B7280';
                ctx.fillText('Total Paid', centerX, centerY - 16);

                // Total amount
                ctx.font = '700 22px "JetBrains Mono", monospace';
                ctx.fillStyle = '#111827';
                ctx.fillText(this.calculator.formatCurrency(totalPaid), centerX, centerY + 10);

                // Percentages
                ctx.font = '400 11px Inter, sans-serif';
                ctx.fillStyle = this.colors.primary;
                ctx.fillText(`Principal: ${principalPercent}%`, centerX, centerY + 40);
                ctx.fillStyle = this.colors.secondary;
                ctx.fillText(`Interest: ${interestPercent}%`, centerX, centerY + 56);

                ctx.restore();
            }
        };

        // Register plugin if not already registered
        if (!Chart.registry.getPlugin('centerText')) {
            Chart.register(plugin);
        }
    }

    /**
     * Render loan balance line chart
     * @param {Array} schedule - Payment schedule
     */
    renderBalanceChart(schedule) {
        const ctx = document.getElementById('balance-chart');
        if (!ctx) return;

        if (!schedule.length) {
            this.clearChart('balance-chart');
            return;
        }

        // Sample data points for performance (max 50 points)
        const maxPoints = 50;
        const step = Math.max(1, Math.ceil(schedule.length / maxPoints));
        const sampledData = [];

        for (let i = 0; i < schedule.length; i += step) {
            const row = schedule[i];
            sampledData.push({
                x: row.paymentNumber,
                y: row.endingBalance,
                date: this.calculator.formatDate(row.paymentDate)
            });
        }

        // Always include the last point
        const lastRow = schedule[schedule.length - 1];
        if (lastRow && sampledData[sampledData.length - 1].x !== lastRow.paymentNumber) {
            sampledData.push({
                x: lastRow.paymentNumber,
                y: lastRow.endingBalance,
                date: this.calculator.formatDate(lastRow.paymentDate)
            });
        }

        const data = {
            datasets: [{
                label: 'Loan Balance',
                data: sampledData.map(d => ({ x: d.x, y: d.y })),
                borderColor: this.colors.primary,
                backgroundColor: this.hexToRgba(this.colors.primary, 0.1),
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointRadius: 0,
                pointHoverRadius: 6,
                pointBackgroundColor: this.colors.primary,
                pointBorderColor: '#FFFFFF',
                pointBorderWidth: 2
            }]
        };

        const options = {
            responsive: true,
            maintainAspectRatio: true,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: true,
                    backgroundColor: '#1F2937',
                    titleColor: '#FFFFFF',
                    bodyColor: '#FFFFFF',
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        title: (items) => {
                            const item = items[0];
                            const dataPoint = sampledData.find(d => d.x === item.parsed.x);
                            return dataPoint ? `Payment ${dataPoint.x} (${dataPoint.date})` : '';
                        },
                        label: (context) => {
                            return `Balance: ${this.calculator.formatCurrency(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'Payment Number',
                        color: '#6B7280',
                        font: { size: 12, weight: '500' }
                    },
                    grid: {
                        color: '#E5E7EB',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#9CA3AF',
                        font: { size: 11 }
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Balance',
                        color: '#6B7280',
                        font: { size: 12, weight: '500' }
                    },
                    grid: {
                        color: '#E5E7EB',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#9CA3AF',
                        font: { size: 11, family: '"JetBrains Mono", monospace' },
                        callback: (value) => this.calculator.formatCurrency(value, false)
                    },
                    beginAtZero: true
                }
            },
            animation: {
                duration: 1000,
                easing: 'easeOutQuart'
            }
        };

        if (this.balanceChart) {
            this.balanceChart.data = data;
            this.balanceChart.update();
        } else {
            this.balanceChart = new Chart(ctx, {
                type: 'line',
                data: data,
                options: options
            });
        }
    }

    /**
     * Clear a chart
     * @param {string} canvasId - Canvas element ID
     */
    clearChart(canvasId) {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        const chart = canvasId === 'breakdown-chart' ? this.breakdownChart : this.balanceChart;
        if (chart) {
            chart.destroy();
            if (canvasId === 'breakdown-chart') {
                this.breakdownChart = null;
            } else {
                this.balanceChart = null;
            }
        }

        // Clear canvas
        const context = ctx.getContext('2d');
        context.clearRect(0, 0, ctx.width, ctx.height);
    }

    /**
     * Destroy all charts
     */
    destroy() {
        if (this.breakdownChart) {
            this.breakdownChart.destroy();
            this.breakdownChart = null;
        }
        if (this.balanceChart) {
            this.balanceChart.destroy();
            this.balanceChart = null;
        }
    }

    /**
     * Convert hex color to rgba
     * @param {string} hex - Hex color
     * @param {number} alpha - Alpha value
     * @returns {string} RGBA color
     */
    hexToRgba(hex, alpha) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
}