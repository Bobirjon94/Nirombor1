import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { Layout } from "@/components/layout";

// Pages
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import AdminProducts from "@/pages/admin-products";
import AdminOrders from "@/pages/admin-orders";
import ShopCatalog from "@/pages/shop-catalog";
import Inventory from "@/pages/inventory";
import Shops from "@/pages/shops";
import Deliveries from "@/pages/deliveries";
import Users from "@/pages/users";
import Promotions from "@/pages/promotions";
import Reports from "@/pages/reports";
import MyOrders from "@/pages/my-orders";
import MyDeliveries from "@/pages/my-deliveries";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 2, // 2 mins
    }
  }
});

// A wrapper to enforce auth and layout
function ProtectedRoute({ component: Component, roles }: { component: any, roles?: string[] }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) return null; // Handled by AuthProvider
  
  if (!isAuthenticated) {
    // Should be redirected by AuthProvider, but safe fallback
    return null;
  }

  if (roles && user && !roles.includes(user.role)) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center text-center">
        <h2 className="text-2xl font-bold text-destructive mb-2">Access Denied</h2>
        <p className="text-muted-foreground">You don't have permission to view this page.</p>
      </div>
    );
  }

  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      
      {/* Protected Routes wrapped in Layout */}
      <Route path="/">
        {() => <Layout><ProtectedRoute component={Dashboard} /></Layout>}
      </Route>
      
      <Route path="/products">
        {() => <Layout><ProtectedRoute component={AdminProducts} roles={['admin']} /></Layout>}
      </Route>

      <Route path="/orders">
        {() => <Layout><ProtectedRoute component={AdminOrders} roles={['admin', 'agent']} /></Layout>}
      </Route>

      <Route path="/catalog">
        {() => <Layout><ProtectedRoute component={ShopCatalog} roles={['shop']} /></Layout>}
      </Route>
      
      <Route path="/inventory">
        {() => <Layout><ProtectedRoute component={Inventory} roles={['admin', 'shop', 'agent']} /></Layout>}
      </Route>

      <Route path="/shops">
        {() => <Layout><ProtectedRoute component={Shops} roles={['admin', 'agent']} /></Layout>}
      </Route>

      <Route path="/deliveries">
        {() => <Layout><ProtectedRoute component={Deliveries} roles={['admin']} /></Layout>}
      </Route>

      <Route path="/users">
        {() => <Layout><ProtectedRoute component={Users} roles={['admin']} /></Layout>}
      </Route>

      <Route path="/promotions">
        {() => <Layout><ProtectedRoute component={Promotions} roles={['admin']} /></Layout>}
      </Route>

      <Route path="/reports">
        {() => <Layout><ProtectedRoute component={Reports} roles={['admin']} /></Layout>}
      </Route>

      <Route path="/my-orders">
        {() => <Layout><ProtectedRoute component={MyOrders} roles={['shop']} /></Layout>}
      </Route>

      <Route path="/my-deliveries">
        {() => <Layout><ProtectedRoute component={MyDeliveries} roles={['delivery']} /></Layout>}
      </Route>

      <Route path="/my-routes">
        {() => <Layout><ProtectedRoute component={MyDeliveries} roles={['delivery']} /></Layout>}
      </Route>
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
