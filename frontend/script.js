// ========================================
// CUSTOMER CHURN INTELLIGENCE DASHBOARD
// ========================================

// FastAPI backend URL
console.log("Dashboard JavaScript loaded");

console.log("Refresh button:", document.getElementById("refreshBtn"));
const API_BASE = "https://customer-churn-analysis-ashen.vercel.app";

// Chart instances

let planChart = null;

let contractChart = null;

let reasonChart = null;

// ========================================
// HELPER FUNCTIONS
// ========================================

// Fetch API data

async function fetchData(endpoint) {
  const response = await fetch(`${API_BASE}${endpoint}`);

  if (!response.ok) {
    throw new Error(`${endpoint} failed with status ${response.status}`);
  }

  return await response.json();
}

// Format numbers

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

// Format percentages

function formatPercentage(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

// Safely insert text into HTML

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });
}

// API connection status

function updateAPIStatus(status, message) {
  const apiStatus = document.getElementById("apiStatus");

  apiStatus.classList.remove("connected", "failed");

  if (status === "connected") {
    apiStatus.classList.add("connected");
  }

  if (status === "failed") {
    apiStatus.classList.add("failed");
  }

  apiStatus.innerHTML = `
        <span class="status-dot"></span>
        ${escapeHTML(message)}
    `;
}

// Display errors

function showError(message) {
  const errorContainer = document.getElementById("errorContainer");

  if (errorContainer) {
    errorContainer.textContent = message;
    errorContainer.hidden = false;
  } else {
    console.error(message);
  }
}

// Clear errors

function clearError() {
  const errorContainer = document.getElementById("errorContainer");

  if (errorContainer) {
    errorContainer.hidden = true;
    errorContainer.textContent = "";
  }
}

// Destroy old chart

function destroyChart(chart) {
  if (chart) {
    chart.destroy();
  }
}

// ========================================
// 1. LOAD KPI SUMMARY
// ========================================

async function loadSummary() {
  const data = await fetchData("/api/summary");

  document.getElementById("totalCustomers").textContent = formatNumber(
    data.total_customers,
  );

  document.getElementById("churnedCustomers").textContent = formatNumber(
    data.churned_customers,
  );

  document.getElementById("churnRate").textContent = formatPercentage(
    data.churn_rate,
  );

  document.getElementById("retentionRate").textContent = formatPercentage(
    data.retention_rate,
  );

  return data;
}

// ========================================
// 2. CHART COMMON OPTIONS
// ========================================

function getBarOptions() {
  return {
    responsive: true,

    maintainAspectRatio: false,

    plugins: {
      legend: {
        display: false,
      },

      tooltip: {
        callbacks: {
          label: function (context) {
            return `${context.parsed.y}%`;
          },
        },
      },
    },

    scales: {
      y: {
        beginAtZero: true,

        max: 100,

        ticks: {
          callback: function (value) {
            return `${value}%`;
          },

          font: {
            size: 10,
          },

          color: "#8793a5",
        },

        grid: {
          color: "#edf0f5",
        },

        border: {
          display: false,
        },
      },

      x: {
        ticks: {
          font: {
            size: 10,
          },

          color: "#8793a5",
        },

        grid: {
          display: false,
        },

        border: {
          display: false,
        },
      },
    },
  };
}

// ========================================
// 3. CHURN BY SUBSCRIPTION PLAN
// ========================================

async function loadPlanChart() {
  const data = await fetchData("/api/churn-by-plan");

  const labels = data.map((item) => item.plan_type || "Unknown");

  const values = data.map((item) => Number(item.churn_rate));

  const ctx = document.getElementById("planChart");

  destroyChart(planChart);

  planChart = new Chart(ctx, {
    type: "bar",

    data: {
      labels: labels,

      datasets: [
        {
          label: "Churn Rate",

          data: values,

          backgroundColor: ["#6d91ed", "#8cabeF", "#a9bdf0", "#c1cef3"],

          borderRadius: 7,

          maxBarThickness: 48,
        },
      ],
    },

    options: getBarOptions(),
  });
}

// ========================================
// 4. CHURN BY CONTRACT TYPE
// ========================================

async function loadContractChart() {
  const data = await fetchData("/api/churn-by-contract");

  const labels = data.map((item) => item.contract_type || "Unknown");

  const values = data.map((item) => Number(item.churn_rate));

  const ctx = document.getElementById("contractChart");

  destroyChart(contractChart);

  contractChart = new Chart(ctx, {
    type: "bar",

    data: {
      labels: labels,

      datasets: [
        {
          label: "Churn Rate",

          data: values,

          backgroundColor: ["#68b5a0", "#e6a34c"],

          borderRadius: 7,

          maxBarThickness: 55,
        },
      ],
    },

    options: getBarOptions(),
  });
}

// ========================================
// 5. CANCELLATION REASONS
// ========================================

async function loadReasonChart() {
  const data = await fetchData("/api/churn-reasons");

  const labels = data.map((item) => item.reason);

  const values = data.map((item) => Number(item.customers));

  const ctx = document.getElementById("reasonChart");

  destroyChart(reasonChart);

  reasonChart = new Chart(ctx, {
    type: "doughnut",

    data: {
      labels: labels,

      datasets: [
        {
          data: values,

          backgroundColor: [
            "#4779e8",

            "#68b5a0",

            "#e7ad5c",

            "#e47b7f",

            "#8e83cb",

            "#83a8c7",
          ],

          borderWidth: 3,

          borderColor: "#ffffff",

          hoverOffset: 6,
        },
      ],
    },

    options: {
      responsive: true,

      maintainAspectRatio: false,

      cutout: "62%",

      plugins: {
        legend: {
          position: "bottom",

          labels: {
            usePointStyle: true,

            pointStyle: "circle",

            boxWidth: 7,

            padding: 14,

            font: {
              size: 10,
            },

            color: "#778397",
          },
        },
      },
    },
  });

  return data;
}

// ========================================
// 6. BUSINESS INSIGHTS
// ========================================

function loadInsights(summary, plans, contracts, reasons) {
  const insightsContainer = document.getElementById("insightsList");

  const insights = [];

  // Highest churn plan

  if (plans.length > 0) {
    const highestPlan = [...plans].sort(
      (a, b) => Number(b.churn_rate) - Number(a.churn_rate),
    )[0];

    insights.push({
      title: `${highestPlan.plan_type} plan has the highest churn`,

      description: `${highestPlan.churn_rate}% churn rate among ${highestPlan.total_customers} customers.`,
    });
  }

  // Highest churn contract

  if (contracts.length > 0) {
    const highestContract = [...contracts].sort(
      (a, b) => Number(b.churn_rate) - Number(a.churn_rate),
    )[0];

    insights.push({
      title: `${highestContract.contract_type} contracts show higher churn`,

      description: `${highestContract.churn_rate}% churn rate among ${highestContract.total_customers} customers.`,
    });
  }

  // Most common cancellation reason

  if (reasons.length > 0) {
    const highestReason = [...reasons].sort(
      (a, b) => Number(b.customers) - Number(a.customers),
    )[0];

    insights.push({
      title: `Top cancellation reason: ${highestReason.reason}`,

      description: `${highestReason.customers} customer(s) selected this reason.`,
    });
  }

  // Customer retention

  insights.push({
    title: `${formatPercentage(summary.retention_rate)} customer retention`,

    description: `${summary.retained_customers} customers have no recorded cancellation date.`,
  });

  insightsContainer.innerHTML = insights
    .map(
      (item) => `

        <div class="insight-item">

            <span class="insight-dot"></span>

            <div>

                <h4>${escapeHTML(item.title)}</h4>

                <p>${escapeHTML(item.description)}</p>

            </div>

        </div>

    `,
    )
    .join("");
}

// ========================================
// 7. LOAD COMPLETE DASHBOARD
// ========================================

async function loadDashboard() {
  clearError();

  updateAPIStatus("loading", "Loading data");

  const refreshButton = document.getElementById("refreshBtn");

  refreshButton.disabled = true;

  try {
    // Fetch all API data

    const [summary, plans, contracts, reasons] = await Promise.all([
      loadSummary(),

      fetchData("/api/churn-by-plan"),

      fetchData("/api/churn-by-contract"),

      fetchData("/api/churn-reasons"),
    ]);

    // Load charts

    destroyChart(planChart);

    destroyChart(contractChart);

    destroyChart(reasonChart);

    // Plan chart

    planChart = new Chart(document.getElementById("planChart"), {
      type: "bar",

      data: {
        labels: plans.map((item) => item.plan_type || "Unknown"),

        datasets: [
          {
            label: "Churn Rate",

            data: plans.map((item) => Number(item.churn_rate)),

            backgroundColor: "#6d91ed",

            borderRadius: 7,

            maxBarThickness: 48,
          },
        ],
      },

      options: getBarOptions(),
    });

    // Contract chart

    contractChart = new Chart(document.getElementById("contractChart"), {
      type: "bar",

      data: {
        labels: contracts.map((item) => item.contract_type || "Unknown"),

        datasets: [
          {
            label: "Churn Rate",

            data: contracts.map((item) => Number(item.churn_rate)),

            backgroundColor: "#68b5a0",

            borderRadius: 7,

            maxBarThickness: 55,
          },
        ],
      },

      options: getBarOptions(),
    });

    // Cancellation chart

    reasonChart = new Chart(document.getElementById("reasonChart"), {
      type: "doughnut",

      data: {
        labels: reasons.map((item) => item.reason),

        datasets: [
          {
            data: reasons.map((item) => Number(item.customers)),

            backgroundColor: [
              "#4779e8",

              "#68b5a0",

              "#e7ad5c",

              "#e47b7f",

              "#8e83cb",

              "#83a8c7",
            ],

            borderWidth: 3,

            borderColor: "#ffffff",

            hoverOffset: 6,
          },
        ],
      },

      options: {
        responsive: true,

        maintainAspectRatio: false,

        cutout: "62%",

        plugins: {
          legend: {
            position: "bottom",

            labels: {
              usePointStyle: true,

              pointStyle: "circle",

              boxWidth: 7,

              padding: 14,

              font: {
                size: 10,
              },
            },
          },
        },
      },
    });

    // Generate insights

    loadInsights(
      summary,

      plans,

      contracts,

      reasons,
    );

    // API connected

    updateAPIStatus("connected", "API Connected");
  } catch (error) {
    console.error("Dashboard error:", error);

    updateAPIStatus("failed", "API Unavailable");

    showError(
      `Unable to load dashboard data. Make sure FastAPI is running at ${API_BASE}. Error: ${error.message}`,
    );
  } finally {
    refreshButton.disabled = false;
  }
}

// ========================================
// 8. REFRESH BUTTON
// ========================================

const refreshBtn = document.getElementById("refreshBtn");

if (refreshBtn) {
  refreshBtn.addEventListener("click", () => {
    loadDashboard();
  });
}

// ========================================
// 9. INITIALIZE DASHBOARD
// ========================================

document.addEventListener("DOMContentLoaded", function () {
  loadDashboard();
});
