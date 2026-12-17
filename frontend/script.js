// ======================================================
// CUSTOMER CHURN INTELLIGENCE DASHBOARD
// Dynamic CSV / Excel Upload + SQLite Demo Dashboard
// ======================================================

const API_BASE = "https://customer-churn-analysis-ashen.vercel.app";

let planChart = null;
let contractChart = null;
let reasonChart = null;

let currentSource = "demo";
let uploadedData = null;

// ======================================================
// DOM HELPERS
// ======================================================

function getElement(id) {
  return document.getElementById(id);
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function formatPercentage(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character],
  );
}

// ======================================================
// ERROR HANDLING
// ======================================================

function showError(message) {
  const errorElement =
    getElement("errorMessage") || getElement("errorContainer");

  if (!errorElement) {
    console.error(message);
    return;
  }

  errorElement.textContent = message;
  errorElement.hidden = false;
}

function clearError() {
  const errorElement =
    getElement("errorMessage") || getElement("errorContainer");

  if (!errorElement) return;

  errorElement.textContent = "";
  errorElement.hidden = true;
}

// ======================================================
// API STATUS
// ======================================================

function updateAPIStatus(status, message) {
  const statusElement = getElement("apiStatus");

  if (!statusElement) return;

  statusElement.textContent = message;

  statusElement.classList.remove("online", "offline", "loading");

  statusElement.classList.add(status);
}

// ======================================================
// API REQUEST
// ======================================================

async function fetchData(endpoint) {
  const response = await fetch(`${API_BASE}${endpoint}`);

  if (!response.ok) {
    throw new Error(`Server error: ${response.status}`);
  }

  return await response.json();
}

// ======================================================
// CREATE UPLOAD INTERFACE
// ======================================================

function createUploadInterface() {
  if (getElement("uploadSection")) return;

  const dashboard = document.querySelector("main");

  if (!dashboard) {
    console.error("Main dashboard section not found.");
    return;
  }

  const uploadSection = document.createElement("section");

  uploadSection.id = "uploadSection";
  uploadSection.className = "upload-section";

  uploadSection.innerHTML = `
        <div class="upload-card">

            <div class="upload-heading">
                <div>
                    <span class="upload-label">DATA IMPORT</span>

                    <h2>Analyze Your Own Dataset</h2>

                    <p>
                        Upload a CSV or Excel file to generate
                        customer churn analytics automatically.
                    </p>
                </div>

                <div class="upload-icon">📊</div>
            </div>

            <div class="upload-area" id="uploadArea">

                <div class="upload-symbol">⬆</div>

                <h3>Upload Your Dataset</h3>

                <p>
                    Drag and drop your file here or browse files.
                </p>

                <label for="datasetFile" class="upload-button">
                    Choose File
                </label>

                <input
                    type="file"
                    id="datasetFile"
                    accept=".csv,.xlsx,.xls"
                    hidden
                >

                <p class="file-info">
                    Supported formats: CSV, XLSX, XLS
                </p>

            </div>

            <div id="selectedFile" class="selected-file"></div>

            <button
                id="analyzeBtn"
                class="analyze-button"
                disabled
            >
                Analyze Dataset
            </button>

            <div id="uploadProgress" class="upload-progress"></div>

            <div class="dataset-actions">

                <button id="demoDataBtn" class="secondary-button">
                    View Demo Dataset
                </button>

                <button id="uploadedDataBtn"
                        class="secondary-button"
                        hidden>
                    View Uploaded Dataset
                </button>

            </div>

        </div>
    `;

  dashboard.prepend(uploadSection);

  addUploadStyles();
  setupUploadEvents();
}

// ======================================================
// UPLOAD CSS
// ======================================================

function addUploadStyles() {
  if (getElement("dynamicUploadStyles")) return;

  const style = document.createElement("style");

  style.id = "dynamicUploadStyles";

  style.textContent = `

        .upload-section {
            margin: 25px 0;
        }

        .upload-card {
            background: var(--card-bg, #171c2b);
            border: 1px solid var(--border-color, #30384b);
            border-radius: 18px;
            padding: 25px;
        }

        .upload-heading {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 20px;
            margin-bottom: 25px;
        }

        .upload-heading h2 {
            margin: 8px 0;
        }

        .upload-heading p {
            opacity: 0.7;
        }

        .upload-label {
            font-size: 11px;
            letter-spacing: 2px;
            color: #8b9cff;
            font-weight: bold;
        }

        .upload-icon {
            font-size: 40px;
        }

        .upload-area {
            border: 2px dashed #6574a5;
            border-radius: 15px;
            padding: 35px 15px;
            text-align: center;
            transition: 0.3s;
        }

        .upload-area.dragover {
            border-color: #6d8cff;
            background: rgba(109, 140, 255, 0.1);
        }

        .upload-symbol {
            font-size: 35px;
            margin-bottom: 12px;
        }

        .upload-area h3 {
            margin-bottom: 8px;
        }

        .upload-area p {
            opacity: 0.7;
        }

        .upload-button,
        .analyze-button,
        .secondary-button {
            display: inline-block;
            padding: 11px 20px;
            border: none;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 600;
            margin-top: 12px;
            transition: 0.2s;
        }

        .upload-button {
            background: #536dfe;
            color: white;
        }

        .analyze-button {
            width: 100%;
            background: #536dfe;
            color: white;
            margin-top: 18px;
        }

        .analyze-button:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }

        .secondary-button {
            background: transparent;
            color: inherit;
            border: 1px solid #6574a5;
            margin-right: 8px;
        }

        .upload-button:hover,
        .analyze-button:not(:disabled):hover,
        .secondary-button:hover {
            opacity: 0.8;
        }

        .file-info {
            font-size: 12px;
            margin-top: 15px;
        }

        .selected-file {
            margin-top: 15px;
            font-size: 13px;
        }

        .upload-progress {
            margin-top: 12px;
            font-size: 13px;
        }

        .dataset-actions {
            margin-top: 10px;
        }

        @media(max-width: 600px) {
            .upload-heading {
                align-items: flex-start;
            }

            .upload-card {
                padding: 18px;
            }
        }
    `;

  document.head.appendChild(style);
}

// ======================================================
// UPLOAD EVENTS
// ======================================================

function setupUploadEvents() {
  const fileInput = getElement("datasetFile");
  const uploadArea = getElement("uploadArea");
  const analyzeBtn = getElement("analyzeBtn");

  const demoBtn = getElement("demoDataBtn");
  const uploadedBtn = getElement("uploadedDataBtn");

  fileInput.addEventListener("change", function () {
    const file = this.files[0];

    if (!file) return;

    selectFile(file);
  });

  uploadArea.addEventListener("dragover", (event) => {
    event.preventDefault();
    uploadArea.classList.add("dragover");
  });

  uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("dragover");
  });

  uploadArea.addEventListener("drop", (event) => {
    event.preventDefault();

    uploadArea.classList.remove("dragover");

    const file = event.dataTransfer.files[0];

    if (!file) return;

    const allowed = /\.(csv|xlsx|xls)$/i.test(file.name);

    if (!allowed) {
      showError("Please upload a CSV or Excel file.");
      return;
    }

    fileInput.files = event.dataTransfer.files;

    selectFile(file);
  });

  analyzeBtn.addEventListener("click", analyzeUploadedFile);

  demoBtn.addEventListener("click", () => {
    currentSource = "demo";
    uploadedData = null;
    loadDashboard();
  });

  uploadedBtn.addEventListener("click", () => {
    if (!uploadedData) return;

    currentSource = "upload";

    renderDashboard(uploadedData);
  });
}

// ======================================================
// SELECT FILE
// ======================================================

function selectFile(file) {
  clearError();

  const allowed = /\.(csv|xlsx|xls)$/i.test(file.name);

  if (!allowed) {
    showError("Only CSV, XLSX and XLS files are supported.");
    return;
  }

  // Maximum file size: 10 MB
  if (file.size > 10 * 1024 * 1024) {
    showError("File size must be less than 10 MB.");
    return;
  }

  getElement("selectedFile").textContent =
    `Selected: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`;

  getElement("analyzeBtn").disabled = false;
}

// ======================================================
// UPLOAD AND ANALYZE DATASET
// ======================================================

async function analyzeUploadedFile() {
  const fileInput = getElement("datasetFile");
  const file = fileInput.files[0];

  if (!file) {
    showError("Please select a dataset first.");
    return;
  }

  clearError();

  const analyzeBtn = getElement("analyzeBtn");
  const progress = getElement("uploadProgress");

  analyzeBtn.disabled = true;

  progress.textContent = "Uploading and analyzing your dataset...";

  updateAPIStatus("loading", "Analyzing Dataset");

  try {
    const formData = new FormData();

    formData.append("file", file);

    const response = await fetch(`${API_BASE}/api/analyze-upload`, {
      method: "POST",
      body: formData,
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.detail || "Unable to analyze this dataset.");
    }

    uploadedData = normalizeUploadResponse(result);

    currentSource = "upload";

    getElement("uploadedDataBtn").hidden = false;

    progress.textContent = `Successfully analyzed ${formatNumber(uploadedData.summary.total_customers)} customers.`;

    renderDashboard(uploadedData);
  } catch (error) {
    console.error("Upload error:", error);

    progress.textContent = "";

    showError(error.message || "Something went wrong during upload.");

    updateAPIStatus("offline", "Upload Failed");
  } finally {
    analyzeBtn.disabled = false;
  }
}

// ======================================================
// NORMALIZE UPLOAD RESPONSE
// ======================================================

function normalizeUploadResponse(data) {
  return {
    summary: data.summary || {},

    plans: data.churn_by_plan || data.plans || [],

    contracts: data.churn_by_contract || data.contracts || [],

    reasons: data.churn_reasons || data.reasons || [],
  };
}

// ======================================================
// LOAD ORIGINAL SQLITE DASHBOARD
// ======================================================

async function loadDashboard() {
  clearError();

  updateAPIStatus("loading", "Connecting...");

  try {
    const [summary, plans, contracts, reasons] = await Promise.all([
      fetchData("/api/summary"),

      fetchData("/api/churn-by-plan"),

      fetchData("/api/churn-by-contract"),

      fetchData("/api/churn-reasons"),
    ]);

    currentSource = "demo";

    const dashboardData = {
      summary,
      plans,
      contracts,
      reasons,
    };

    renderDashboard(dashboardData);

    updateAPIStatus("online", "API Connected");
  } catch (error) {
    console.error("Dashboard error:", error);

    updateAPIStatus("offline", "API Offline");

    showError("Unable to load dashboard data. Please check your backend API.");
  }
}

// ======================================================
// RENDER COMPLETE DASHBOARD
// ======================================================

function renderDashboard(data) {
  clearError();

  const summary = data.summary || {};

  updateSummary(summary);

  renderPlanChart(data.plans || []);

  renderContractChart(data.contracts || []);

  renderReasonChart(data.reasons || []);

  loadInsights(
    summary,
    data.plans || [],
    data.contracts || [],
    data.reasons || [],
  );

  updateAPIStatus(
    "online",
    currentSource === "upload" ? "Uploaded Dataset" : "Demo Database",
  );
}

// ======================================================
// UPDATE KPI CARDS
// ======================================================

function updateSummary(summary) {
  if (getElement("totalCustomers")) {
    getElement("totalCustomers").textContent = formatNumber(
      summary.total_customers,
    );
  }

  if (getElement("churnedCustomers")) {
    getElement("churnedCustomers").textContent = formatNumber(
      summary.churned_customers,
    );
  }

  if (getElement("churnRate")) {
    getElement("churnRate").textContent = formatPercentage(summary.churn_rate);
  }

  if (getElement("retentionRate")) {
    getElement("retentionRate").textContent = formatPercentage(
      summary.retention_rate,
    );
  }
}

// ======================================================
// DESTROY OLD CHARTS
// ======================================================

function destroyCharts() {
  if (planChart) {
    planChart.destroy();
    planChart = null;
  }

  if (contractChart) {
    contractChart.destroy();
    contractChart = null;
  }

  if (reasonChart) {
    reasonChart.destroy();
    reasonChart = null;
  }
}

// ======================================================
// PLAN CHART
// ======================================================

function renderPlanChart(data) {
  const canvas = getElement("planChart");

  if (!canvas || typeof Chart === "undefined") return;

  if (planChart) {
    planChart.destroy();
  }

  const labels = data.map((item) => item.plan_type || item.plan || "Unknown");

  const values = data.map((item) => Number(item.churn_rate || 0));

  planChart = new Chart(canvas, {
    type: "bar",

    data: {
      labels,

      datasets: [
        {
          label: "Churn Rate (%)",

          data: values,

          backgroundColor: "#6578ff",

          borderRadius: 7,
        },
      ],
    },

    options: {
      responsive: true,

      maintainAspectRatio: false,

      plugins: {
        legend: {
          display: false,
        },
      },

      scales: {
        y: {
          beginAtZero: true,
          max: 100,
        },
      },
    },
  });
}

// ======================================================
// CONTRACT CHART
// ======================================================

function renderContractChart(data) {
  const canvas = getElement("contractChart");

  if (!canvas || typeof Chart === "undefined") return;

  if (contractChart) {
    contractChart.destroy();
  }

  const labels = data.map(
    (item) => item.contract_type || item.contract || "Unknown",
  );

  const values = data.map((item) => Number(item.churn_rate || 0));

  contractChart = new Chart(canvas, {
    type: "bar",

    data: {
      labels,

      datasets: [
        {
          label: "Churn Rate (%)",

          data: values,

          backgroundColor: "#e6a34c",

          borderRadius: 7,
        },
      ],
    },

    options: {
      responsive: true,

      maintainAspectRatio: false,

      plugins: {
        legend: {
          display: false,
        },
      },

      scales: {
        y: {
          beginAtZero: true,
          max: 100,
        },
      },
    },
  });
}

// ======================================================
// CHURN REASONS CHART
// ======================================================

function renderReasonChart(data) {
  const canvas = getElement("reasonChart");

  if (!canvas || typeof Chart === "undefined") return;

  if (reasonChart) {
    reasonChart.destroy();
  }

  const labels = data.map(
    (item) => item.reason || item.cancellation_reason || "Unknown",
  );

  const values = data.map((item) =>
    Number(item.customers || item.total_customers || 0),
  );

  reasonChart = new Chart(canvas, {
    type: "doughnut",

    data: {
      labels,

      datasets: [
        {
          data: values,

          backgroundColor: [
            "#6578ff",
            "#e6a34c",
            "#36b9a0",
            "#d76b8a",
            "#a78bfa",
            "#56a3d9",
            "#d6c36a",
          ],

          borderWidth: 2,
        },
      ],
    },

    options: {
      responsive: true,

      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: "bottom",
        },
      },
    },
  });
}

// ======================================================
// BUSINESS INSIGHTS
// ======================================================

function loadInsights(summary, plans, contracts, reasons) {
  const container = getElement("insightsList");

  if (!container) return;

  const insights = [];

  const total = Number(summary.total_customers || 0);

  const churned = Number(summary.churned_customers || 0);

  const churnRate = Number(summary.churn_rate || 0);

  const retentionRate = Number(summary.retention_rate || 0);

  if (total === 0) {
    container.innerHTML = `
            <p>No customer data is available for analysis.</p>
        `;

    return;
  }

  insights.push(`
        <div class="insight-item">
            <strong>Customer Base</strong>
            <p>
                Your dataset contains ${formatNumber(total)}
                customers.
            </p>
        </div>
    `);

  insights.push(`
        <div class="insight-item">
            <strong>Customer Churn</strong>
            <p>
                ${formatNumber(churned)} customers have churned,
                representing ${formatPercentage(churnRate)}
                of your customer base.
            </p>
        </div>
    `);

  insights.push(`
        <div class="insight-item">
            <strong>Customer Retention</strong>
            <p>
                Your retention rate is
                ${formatPercentage(retentionRate)}.
            </p>
        </div>
    `);

  if (plans.length > 0) {
    const highestPlan = [...plans].sort(
      (a, b) => Number(b.churn_rate || 0) - Number(a.churn_rate || 0),
    )[0];

    insights.push(`
            <div class="insight-item">
                <strong>Plan Analysis</strong>
                <p>
                    ${escapeHTML(highestPlan.plan_type || highestPlan.plan || "Unknown")}
                    has the highest churn rate at
                    ${formatPercentage(highestPlan.churn_rate)}.
                </p>
            </div>
        `);
  }

  if (contracts.length > 0) {
    const highestContract = [...contracts].sort(
      (a, b) => Number(b.churn_rate || 0) - Number(a.churn_rate || 0),
    )[0];

    insights.push(`
            <div class="insight-item">
                <strong>Contract Analysis</strong>
                <p>
                    ${escapeHTML(highestContract.contract_type || highestContract.contract || "Unknown")}
                    customers have the highest contract-based
                    churn rate at
                    ${formatPercentage(highestContract.churn_rate)}.
                </p>
            </div>
        `);
  }

  if (reasons.length > 0) {
    const highestReason = [...reasons].sort(
      (a, b) => Number(b.customers || 0) - Number(a.customers || 0),
    )[0];

    insights.push(`
            <div class="insight-item">
                <strong>Churn Reasons</strong>
                <p>
                    The most frequently reported churn reason is
                    ${escapeHTML(highestReason.reason || "Unknown")},
                    affecting
                    ${formatNumber(highestReason.customers)}
                    customers.
                </p>
            </div>
        `);
  }

  container.innerHTML = insights.join("");
}

// ======================================================
// REFRESH BUTTON
// ======================================================

function setupRefreshButton() {
  const refreshBtn = getElement("refreshBtn");

  if (!refreshBtn) return;

  refreshBtn.addEventListener("click", () => {
    if (currentSource === "upload" && uploadedData) {
      renderDashboard(uploadedData);
    } else {
      loadDashboard();
    }
  });
}

// ======================================================
// INITIALIZE DASHBOARD
// ======================================================

document.addEventListener("DOMContentLoaded", () => {
  createUploadInterface();

  setupRefreshButton();

  loadDashboard();
});
