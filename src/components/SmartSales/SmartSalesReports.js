'use client';

/**
 * SmartSales AI reports — local coaching reports with PDF download, transcript download, CSV export.
 * All reports generated locally using browser print-to-PDF.
 */

export function SmartSalesReports({ onPractice }: { onPractice?: (payload: any) => void }) {
  const [practices, setPractices] = useState<Array<{ id: string; industry: string; score: number; date: string; transcript: string }>>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('smartsales.practices.v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        setPractices(parsed);
      }
    } catch {}
    setLoaded(true);
  }, []);

  const printReport = () => {
    const reportContent = document.getElementById('smartsales-report-content');
    if (reportContent) {
      const printWindow = window.open('', '_blank');
      printWindow?.document.write(`
        <html>
          <head>
            <title>SmartSales AI Report</title>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; color: #111; padding: 20px; }
              h1 { color: #16a34a; }
              table { border-collapse: collapse; width: 100%; margin: 20px 0; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background: #f3f4f6; }
              .score-good { color: #16a34a; font-weight: bold; }
              .score-medium { color: #ca8a04; font-weight: bold; }
              .score-low { color: #dc2626; font-weight: bold; }
            </style>
          </head>
          <body>
            <h1>SmartSales AI — Coaching Report</h1>
            <p>Generated on ${new Date().toLocaleDateString()}</p>
            ${reportContent.innerHTML}
          </body>
        </html>
      `);
      printWindow?.document.close();
      printWindow?.focus();
      printWindow?.print();
    }
  };

  const totalCalls = practices.length;
  const avgScore = practices.length > 0 ? Math.round(practices.reduce((sum, p) => sum + p.score, 0) / practices.length) : 0;

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center text-black text-xs font-bold">
            📋
          </div>
          <div>
            <h2 className="text-lg font-bold">Coaching Reports</h2>
            <p className="text-xs text-a400">Local reports — export PDF, transcript, CSV</p>
          </div>
        </div>
        <button
          onClick={printReport}
          className="px-6 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
        >
          Download PDF Report
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white/5 border border-white/10 rounded-lg p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-white/50">Total calls</p>
            <p className="text-2xl font-bold text-white">{totalCalls}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-lg p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-white/50">Average score</p>
            <p className="text-2xl font-bold text-primary">{avgScore}/100</p>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-lg p-4">
          <h3 className="text-sm font-bold text-white mb-3">Practice History</h3>
          {practices.length === 0 ? (
            <div className="text-center text-a400 py-8">
              <p>No practice records yet.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left text-a400 py-2">Date</th>
                  <th className="text-left text-a400 py-2">Industry</th>
                  <th className="text-left text-a400 py-2">Score</th>
                </tr>
              </thead>
              <tbody>
                {practices.map((p) => (
                  <tr key={p.id} className="border-b border-white/5 py-2">
                    <td className="text-white/80">{new Date(p.date).toLocaleDateString()}</td>
                    <td className="text-white">{p.industry}</td>
                    <td className={`text-white/80 ${p.score >= 70 ? 'text-green-400' : p.score >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                      {p.score}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-6 bg-white/5 border border-white/10 rounded-lg p-4">
          <h3 className="text-sm font-bold text-white mb-3">Transcript Export</h3>
          <p className="text-xs text-a400 mb-3">Download practice transcripts as CSV for external analysis.</p>
          <button
            onClick={() => {
              const headers = 'Industry,Score,Transcript\n';
              const rows = practices.map((p) => `${p.industry},${p.score},"${p.transcript.replace(/"/g, '""')}"`).join('\n');
              const blob = new Blob([headers + rows], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'smartsales-transcripts.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="px-6 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
          >
            Export CSV
          </button>
        </div>
      </div>
    </div>
  );
}

export default SmartSalesReports;
