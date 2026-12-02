import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Provider, useDispatch } from "react-redux";
import { store } from "./store/store";
import { Suspense, lazy, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { setUser, setSession, setLoading, logout } from "./store/slices/authSlice";
import { clearShops } from "./store/slices/shopSlice";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AppLayout } from "./components/Layout/AppLayout";
import api, { setUnauthorizedHandler } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import VisitorLogger from "./hooks/visitlog";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Products = lazy(() => import("./pages/Products"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Categories = lazy(() => import("./pages/Categories"));
const POS = lazy(() => import("./pages/POS"));
const Sales = lazy(() => import("./pages/Sales"));
const Invoices = lazy(() => import("./pages/Invoices"));
const Reports = lazy(() => import("./pages/Reports"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Customers = lazy(() => import("./pages/Customers"));
const UserManagement = lazy(() => import("./pages/UserManagement"));
const AuditLogs = lazy(() => import("./pages/AuditLogs"));
const Profile = lazy(() => import("./pages/Profile"));
const MyShops = lazy(() => import("./pages/MyShops"));
const BackupExport = lazy(() => import("./pages/BackupExport"));
const Notifications = lazy(() => import("./pages/Notifications"));
const NotFound = lazy(() => import("./pages/NotFound"));

setUnauthorizedHandler(() => {
  store.dispatch(logout());
  store.dispatch(clearShops());
});

const PageFallback = () => (
  <div className="min-h-[300px] flex items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

function AuthHandler({ children }) {
  const dispatch = useDispatch();

  useEffect(() => {
    const checkAuth = async () => {
      const token = sessionStorage.getItem('token');
      if (token) {
        try {
          const response = await api.get('/auth/me');
          dispatch(setSession({ user: response.data, access_token: token }));
        } catch (e) {
          console.error("Auth check failed:", e);
          sessionStorage.removeItem('token');
          sessionStorage.removeItem('activeShop');
          localStorage.removeItem('activeShop');
          queryClient.clear();
          dispatch(clearShops());
          dispatch(setUser(null));
        }
      } else {
        sessionStorage.removeItem('activeShop');
        localStorage.removeItem('activeShop');
        queryClient.clear();
        dispatch(clearShops());
        dispatch(setUser(null));
      }
      dispatch(setLoading(false));
    };
    checkAuth();
  }, [dispatch]);

  return <>{children}</>;
}

const App = () => (
  <Provider store={store}>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <VisitorLogger />
          <AuthHandler>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/dashboard" element={<ProtectedRoute>
                  <AppLayout>
                    <Dashboard />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/products" element={<ProtectedRoute>
                  <AppLayout>
                    <Products />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/inventory" element={<ProtectedRoute>
                  <AppLayout>
                    <Inventory />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/categories" element={<ProtectedRoute>
                  <AppLayout>
                    <Categories />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/pos" element={<ProtectedRoute>
                  <AppLayout>
                    <POS />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/sales" element={<ProtectedRoute>
                  <AppLayout>
                    <Sales />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/invoices" element={<ProtectedRoute>
                  <AppLayout>
                    <Invoices />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/invoices/:id" element={<ProtectedRoute>
                  <AppLayout>
                    <Invoices />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/reports" element={<ProtectedRoute>
                  <AppLayout>
                    <Reports />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/suppliers" element={<ProtectedRoute>
                  <AppLayout>
                    <Suppliers />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/customers" element={<ProtectedRoute>
                  <AppLayout>
                    <Customers />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/users" element={<ProtectedRoute>
                  <AppLayout>
                    <UserManagement />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/audit-logs" element={<ProtectedRoute>
                  <AppLayout>
                    <AuditLogs />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute>
                  <AppLayout>
                    <Profile />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/shops" element={<ProtectedRoute>
                  <AppLayout>
                    <MyShops />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/backup-export" element={<ProtectedRoute>
                  <AppLayout>
                    <BackupExport />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="/notifications" element={<ProtectedRoute>
                  <AppLayout>
                    <Notifications />
                  </AppLayout>
                </ProtectedRoute>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </AuthHandler>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </Provider>
);

export default App;
