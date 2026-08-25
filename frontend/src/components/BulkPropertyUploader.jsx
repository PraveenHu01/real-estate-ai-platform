import React, { useState, useRef } from 'react';
import {
  Upload, FileText, CheckCircle2, AlertCircle, Download,
  Trash2, Database, Sparkles, Loader2, ArrowRight
} from 'lucide-react';
import api from '../services/api';

export default function BulkPropertyUploader({ onUploadComplete }) {
  const [file, setFile] = useState(null);
  const [parsedRows, setParsedRows] = useState([]);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef(null);

  // Parse CSV string into array of objects
  const parseCSV = (text) => {
    const lines = text.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV file must contain a header row and at least one property record.');
    }

    // Split headers
    const rawHeaders = lines[0].split(',').map((h) => h.trim().replace(/^["']|["']$/g, '').toLowerCase());
    
    // Map common aliases
    const headerMap = {
      title: 'title',
      name: 'title',
      city: 'city',
      location: 'location',
      locality: 'location',
      address: 'address',
      price_lakhs: 'price_lakhs',
      price: 'price_lakhs',
      cost: 'price_lakhs',
      area_sqft: 'area_sqft',
      area: 'area_sqft',
      sqft: 'area_sqft',
      bedrooms: 'bedrooms',
      bedroom: 'bedrooms',
      bhk: 'bedrooms',
      bathrooms: 'bathrooms',
      baths: 'bathrooms',
      bath: 'bathrooms',
      age_years: 'age_years',
      age: 'age_years',
      parking: 'parking',
      floor: 'floor',
      total_floors: 'total_floors',
      furnished: 'furnished',
      furnishing: 'furnished',
      seller_name: 'seller_name',
      owner_name: 'seller_name',
      seller_phone: 'seller_phone',
      phone: 'seller_phone',
      contact: 'seller_phone',
      seller_email: 'seller_email',
      email: 'seller_email',
      image_url: 'image_url',
      images: 'image_url',
      description: 'description',
    };

    const properties = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Handle quoted commas properly
      const rowValues = [];
      let inQuotes = false;
      let currentValue = '';

      for (let char of line) {
        if (char === '"' || char === "'") {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          rowValues.push(currentValue.trim().replace(/^["']|["']$/g, ''));
          currentValue = '';
        } else {
          currentValue += char;
        }
      }
      rowValues.push(currentValue.trim().replace(/^["']|["']$/g, ''));

      const prop = {};
      rawHeaders.forEach((h, colIndex) => {
        const standardKey = headerMap[h] || h;
        prop[standardKey] = rowValues[colIndex] || '';
      });

      // Basic normalization
      if (prop.title || prop.city || prop.price_lakhs) {
        prop.price_lakhs = parseFloat(prop.price_lakhs) || 50;
        prop.area_sqft = parseFloat(prop.area_sqft) || 1000;
        prop.bedrooms = parseInt(prop.bedrooms, 10) || 2;
        prop.bathrooms = parseInt(prop.bathrooms, 10) || 2;
        prop.age_years = parseInt(prop.age_years, 10) || 0;
        prop.city = prop.city || 'Bhopal';
        prop.location = prop.location || 'Prime Locality';
        prop.title = prop.title || `${prop.bedrooms} BHK Property in ${prop.location}, ${prop.city}`;
        prop.furnished = prop.furnished || 'Semi-Furnished';
        properties.push(prop);
      }
    }

    return properties;
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setFile(selected);
    setParseError('');
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result;
        if (typeof content !== 'string') return;

        let parsed = [];
        if (selected.name.endsWith('.json')) {
          const json = JSON.parse(content);
          parsed = Array.isArray(json) ? json : (json.properties || []);
        } else {
          parsed = parseCSV(content);
        }

        if (parsed.length === 0) {
          throw new Error('No valid property records found in the file.');
        }

        setParsedRows(parsed);
      } catch (err) {
        setParseError(err.message || 'Failed to parse file. Please check format.');
        setParsedRows([]);
      }
    };
    reader.readAsText(selected);
  };

  const handleDownloadTemplate = () => {
    const sampleCsv =
      'title,city,location,price_lakhs,area_sqft,bedrooms,bathrooms,age_years,furnished,seller_name,seller_phone\n' +
      'Luxury 3 BHK Apartment in Arera Colony,Bhopal,Arera Colony,85.5,1650,3,3,2,Fully-Furnished,Rajesh Sharma,+919876543210\n' +
      'Modern 2 BHK Flat in Vijay Nagar,Indore,Vijay Nagar,62.0,1200,2,2,0,Semi-Furnished,Sunita Verma,+919876543211\n' +
      'Spacious 4 BHK Villa in Whitefield,Bengaluru,Whitefield,240.0,3200,4,4,1,Semi-Furnished,Amit Patel,+919876543212\n' +
      'Sea View 3 BHK Flat in Bandra West,Mumbai,Bandra West,450.0,2100,3,3,4,Fully-Furnished,Kiran Mehta,+919876543213\n' +
      'Premium 3 BHK Penthouse in Golf Course Road,Gurgaon,Sector 54,320.0,2800,3,4,1,Fully-Furnished,Rohit Malhotra,+919876543214';

    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'real_estate_properties_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleBulkImport = async () => {
    if (parsedRows.length === 0) return;

    setImporting(true);
    setParseError('');
    setProgress(20);

    try {
      // Chunk into batches of 100
      const batchSize = 100;
      let totalImported = 0;
      let totalFailed = 0;

      for (let i = 0; i < parsedRows.length; i += batchSize) {
        const slice = parsedRows.slice(i, i + batchSize);
        const res = await api.post('/properties/bulk-upload', { properties: slice });
        // `importedCount || slice.length` reported every row as imported when
        // the server imported none, because 0 is falsy. Trust the server's
        // count, including zero.
        const imported = res.data?.importedCount;
        totalImported += Number.isFinite(imported) ? imported : 0;
        totalFailed += res.data?.failedCount || 0;
        setProgress(Math.round(((i + slice.length) / parsedRows.length) * 100));
      }

      setImportResult({
        success: true,
        imported: totalImported,
        failed: totalFailed,
      });

      if (onUploadComplete) {
        onUploadComplete(totalImported);
      }
    } catch (err) {
      console.error('[BulkPropertyUploader]', err);
      setParseError(err.response?.data?.message || 'Failed to upload property batch.');
    } finally {
      setImporting(false);
    }
  };

  const resetUploader = () => {
    setFile(null);
    setParsedRows([]);
    setParseError('');
    setImportResult(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-6">
      
      {/* Header & Download Template bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-blue-900/20 via-indigo-900/20 to-slate-900 border border-blue-500/30 rounded-2xl">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-400" />
            <span>Bulk Property Data Accumulator</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Ingest spreadsheets / CSV datasets of properties in bulk with automatic AI ROI and valuation scoring.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 hover:text-white transition shadow-sm"
        >
          <Download className="w-4 h-4 text-blue-400" />
          <span>Download Sample CSV Template</span>
        </button>
      </div>

      {/* Upload Zone */}
      {!file && (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-700 hover:border-blue-500 rounded-2xl p-10 text-center cursor-pointer bg-slate-900/40 hover:bg-slate-900/80 transition group"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv, .txt, .json"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="w-16 h-16 rounded-2xl bg-blue-600/10 text-blue-400 group-hover:scale-110 flex items-center justify-center mx-auto mb-4 border border-blue-500/20 transition-transform">
            <Upload className="w-8 h-8" />
          </div>
          <h4 className="text-base font-bold text-white mb-1">
            Choose a CSV or JSON file to bulk upload
          </h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Drag and drop your property listings spreadsheet here, or click to browse files on your computer.
          </p>
          <div className="flex items-center justify-center gap-4 mt-4 text-[11px] text-slate-500">
            <span>✓ Up to 500 properties / file</span>
            <span>✓ Auto AI ROI Scoring</span>
            <span>✓ Duplicate Safe</span>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {parseError && (
        <div className="p-4 bg-red-950/40 border border-red-500/30 text-red-300 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{parseError}</span>
        </div>
      )}

      {/* Success State */}
      {importResult && (
        <div className="p-6 bg-emerald-950/40 border border-emerald-500/40 rounded-2xl text-center space-y-4">
          <div className="w-14 h-14 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
            ✓
          </div>
          <div>
            <h4 className="text-lg font-bold text-white">
              Successfully Ingested {importResult.imported} Properties!
            </h4>
            <p className="text-xs text-slate-300 mt-1">
              All properties are now in the PostgreSQL database with AI valuations, price predictions, and safety ratings computed.
            </p>
          </div>

          <button
            type="button"
            onClick={resetUploader}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition"
          >
            Upload Another Dataset
          </button>
        </div>
      )}

      {/* File Loaded & Preview Table */}
      {file && !importResult && (
        <div className="space-y-4">
          
          {/* File summary bar */}
          <div className="flex items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold text-sm">
                📄
              </div>
              <div>
                <span className="font-bold text-white text-sm block">{file.name}</span>
                <span className="text-xs text-emerald-400 font-semibold">
                  {parsedRows.length} valid property records detected
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={resetUploader}
              className="p-2 text-slate-400 hover:text-red-400 transition"
              title="Remove File"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* Preview Table */}
          <div className="glass-card rounded-2xl overflow-hidden border border-slate-800">
            <div className="px-5 py-3.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Previewing Records (First 5 of {parsedRows.length})
              </span>
              <span className="text-[11px] text-blue-400 font-medium">Ready for Ingestion</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 bg-slate-900/40">
                    <th className="py-2.5 px-4">Title</th>
                    <th className="py-2.5 px-4">City</th>
                    <th className="py-2.5 px-4">Location</th>
                    <th className="py-2.5 px-4">Price</th>
                    <th className="py-2.5 px-4">BHK / Area</th>
                    <th className="py-2.5 px-4">Furnished</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {parsedRows.slice(0, 5).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-4 font-semibold text-white max-w-[220px] truncate">{row.title}</td>
                      <td className="py-2.5 px-4 text-blue-400 font-medium">{row.city}</td>
                      <td className="py-2.5 px-4 text-slate-300">{row.location}</td>
                      <td className="py-2.5 px-4 text-emerald-400 font-bold">₹{row.price_lakhs} L</td>
                      <td className="py-2.5 px-4 text-slate-300">{row.bedrooms} BHK • {row.area_sqft} sqft</td>
                      <td className="py-2.5 px-4 text-slate-400">{row.furnished}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Import Action & Progress */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              ⚡ Clicking import will compute 5-year ROI forecasts and add listings to the platform database.
            </div>

            <button
              type="button"
              disabled={importing || parsedRows.length === 0}
              onClick={handleBulkImport}
              className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importing {progress}%...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-blue-200" />
                  <span>Import {parsedRows.length} Properties to Database</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

        </div>
      )}

    </div>
  );
}
