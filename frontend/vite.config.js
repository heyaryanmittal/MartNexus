import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(() => ({
    server: {
        host: "::",
        port: 3000,
    },
    plugins: [react()],
    resolve: {
        alias: {
            "@": path.resolve(process.cwd(), "./src"),
        },
    },
    build: {
        chunkSizeWarningLimit: 1600,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules')) {
                        if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
                        if (id.includes('jspdf')) return 'vendor-pdf';
                        if (id.includes('xlsx')) return 'vendor-xlsx';
                        if (id.includes('html5-qrcode')) return 'vendor-scanner';
                        return 'vendor';
                    }
                },
            },
        },
    },
}));
