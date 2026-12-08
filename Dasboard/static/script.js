document.addEventListener("DOMContentLoaded", () => {
    let historyData = [];
    let selectedFile = null;
    let dashChartInstance = null;
    let probChartInstance = null;

    // Navigasi Halaman
    const navButtons = document.querySelectorAll(".nav-btn");
    const sections = document.querySelectorAll(".page-section");

    navButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            navButtons.forEach(b => b.classList.remove("active"));
            sections.forEach(s => s.classList.remove("active"));

            btn.classList.add("active");
            const targetId = `page-${btn.getAttribute("data-target")}`;
            document.getElementById(targetId).classList.add("active");
        });
    });

    // Inisialisasi Grafik Dashboard (Chart.js)
    function initDashboardChart() {
        const ctx = document.getElementById("dashboardChart").getContext("2d");
        dashChartInstance = new Chart(ctx, {
            type: "bar",
            data: {
                labels: ["Uang Baru", "Sedikit Lusuh", "Lusuh"],
                datasets: [{
                    label: "Jumlah Lembar",
                    data: [0, 0, 0],
                    backgroundColor: ["#7BB9E8", "#F5B282", "#E087B8"],
                    borderRadius: 10,
                    barThickness: 42
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1, color: "#766E94" }, grid: { color: "rgba(138,107,193,0.1)" } },
                    x: { ticks: { color: "#2C254A", font: { weight: "600" } }, grid: { display: false } }
                }
            }
        });
    }

    initDashboardChart();

    // Upload & Pratinjau Gambar
    const dropZone = document.getElementById("dropZone");
    const imageInput = document.getElementById("imageInput");
    const previewWrapper = document.getElementById("previewWrapper");
    const imagePreview = document.getElementById("imagePreview");
    const analyzeBtn = document.getElementById("analyzeBtn");

    dropZone.addEventListener("click", () => imageInput.click());

    imageInput.addEventListener("change", (e) => {
        if (e.target.files && e.target.files[0]) {
            handleFileSelect(e.target.files[0]);
        }
    });

    function handleFileSelect(file) {
        selectedFile = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            imagePreview.src = e.target.result;
            previewWrapper.classList.remove("hidden");
            document.getElementById("metaFilename").textContent = file.name;
            analyzeBtn.disabled = false;
        };
        reader.readAsDataURL(file);
    }

    // Kirim Gambar ke Backend Flask (/predict)
    analyzeBtn.addEventListener("click", async () => {
        if (!selectedFile) return;

        analyzeBtn.disabled = true;
        analyzeBtn.textContent = "Sedang Menganalisis Citra...";

        const formData = new FormData();
        formData.append("image", selectedFile);

        try {
            const response = await fetch("/predict", {
                method: "POST",
                body: formData
            });

            const data = await response.json();
            if (!response.ok) {
                alert(data.error || "Gagal memproses gambar.");
                return;
            }

            document.getElementById("metaResolution").textContent = data.resolution;
            displayPredictionResult(data);
            addHistoryRecord(data);
        } catch (err) {
            alert("Terjadi kesalahan koneksi ke server.");
        } finally {
            analyzeBtn.disabled = false;
            analyzeBtn.textContent = "Jalankan Klasifikasi";
        }
    });

    function displayPredictionResult(data) {
        document.getElementById("resultEmpty").classList.add("hidden");
        document.getElementById("resultContent").classList.remove("hidden");

        document.getElementById("resLabel").textContent = data.label;
        document.getElementById("resConfidence").textContent = `${data.confidence}%`;

        const labels = Object.keys(data.probabilities);
        const values = Object.values(data.probabilities);

        if (probChartInstance) probChartInstance.destroy();
        const ctx = document.getElementById("probChart").getContext("2d");
        probChartInstance = new Chart(ctx, {
            type: "bar",
            data: {
                labels: labels,
                datasets: [{
                    label: "Probabilitas (%)",
                    data: values,
                    backgroundColor: ["#7BB9E8", "#F5B282", "#E087B8"],
                    borderRadius: 8
                }]
            },
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { max: 100, beginAtZero: true }
                }
            }
        });
    }

    function addHistoryRecord(data) {
        const now = new Date().toLocaleString("id-ID");
        historyData.unshift({
            waktu: now,
            filename: data.filename,
            kondisi: data.label,
            confidence: data.confidence
        });
        updateDashboardAndTable();
    }

    function updateDashboardAndTable(filterText = "") {
        const total = historyData.length;
        const countBaru = historyData.filter(i => i.kondisi === "Uang Baru").length;
        const countSedikit = historyData.filter(i => i.kondisi === "Sedikit Lusuh").length;
        const countLusuh = historyData.filter(i => i.kondisi === "Lusuh").length;

        const avgConf = total > 0
            ? (historyData.reduce((acc, cur) => acc + cur.confidence, 0) / total).toFixed(1)
            : 0;

        document.getElementById("sidebarTotalCount").textContent = `${total} Lembar`;
        document.getElementById("dashTotalBig").textContent = total;
        document.getElementById("dashAvgConf").textContent = `${avgConf}%`;
        document.getElementById("countBaru").textContent = countBaru;
        document.getElementById("countSedikit").textContent = countSedikit;
        document.getElementById("countLusuh").textContent = countLusuh;

        dashChartInstance.data.datasets[0].data = [countBaru, countSedikit, countLusuh];
        dashChartInstance.update();

        // Update Tabel Riwayat
        const tbody = document.getElementById("historyTableBody");
        const filtered = historyData.filter(item =>
            item.filename.toLowerCase().includes(filterText.toLowerCase()) ||
            item.kondisi.toLowerCase().includes(filterText.toLowerCase())
        );

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="empty-cell">Tidak ada data yang sesuai.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(row => `
            <tr>
                <td>${row.waktu}</td>
                <td><strong>${row.filename}</strong></td>
                <td>${row.kondisi}</td>
                <td>${row.confidence}%</td>
            </tr>
        `).join("");
    }

    // Pencarian Riwayat
    document.getElementById("globalSearch").addEventListener("input", (e) => {
        updateDashboardAndTable(e.target.value);
    });

    // Hapus Riwayat
    document.getElementById("clearHistoryBtn").addEventListener("click", () => {
        historyData = [];
        updateDashboardAndTable();
    });

    // Unduh CSV
    document.getElementById("exportCsvBtn").addEventListener("click", () => {
        if (historyData.length === 0) return;
        const csvRows = [
            ["Waktu", "Nama File", "Kondisi", "Confidence (%)"],
            ...historyData.map(r => [r.waktu, r.filename, r.kondisi, r.confidence])
        ];
        const csvContent = "data:text/csv;charset=utf-8," + csvRows.map(e => e.join(",")).join("\n");
        const link = document.createElement("a");
        link.setAttribute("href", encodeURI(csvContent));
        link.setAttribute("download", "riwayat_rupiahvision.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });
});