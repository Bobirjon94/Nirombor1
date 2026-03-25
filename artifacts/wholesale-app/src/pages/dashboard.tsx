import { useAuth } from "@/lib/auth-context";
import { useGetDashboardStats } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { DollarSign, ShoppingCart, PackageOpen, Store, TrendingUp, Truck, AlertCircle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

function AdminDashboard() {
  const { data: stats, isLoading } = useGetDashboardStats();

  if (isLoading || !stats) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-[400px] lg:col-span-2 rounded-xl" />
          <Skeleton className="h-[400px] rounded-xl" />
        </div>
      </div>
    );
  }

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold font-display text-foreground">Overview</h1>
        <p className="text-muted-foreground mt-1 text-lg">Welcome back. Here's what's happening today.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Revenue</CardTitle>
            <div className="p-2 bg-primary/10 rounded-lg text-primary">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{formatCurrency(stats.totalRevenue)}</div>
            <p className={`text-sm mt-2 flex items-center font-medium ${stats.revenueGrowth >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              <TrendingUp className={`h-4 w-4 mr-1 ${stats.revenueGrowth < 0 && 'rotate-180'}`} />
              {Math.abs(stats.revenueGrowth)}% from last month
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Orders</CardTitle>
            <div className="p-2 bg-blue-500/10 rounded-lg text-blue-600">
              <ShoppingCart className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.totalOrders}</div>
            <p className="text-sm text-muted-foreground mt-2 font-medium">
              <span className="text-amber-500 font-bold">{stats.pendingOrders}</span> awaiting approval
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Inventory Alerts</CardTitle>
            <div className="p-2 bg-red-500/10 rounded-lg text-red-600">
              <PackageOpen className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display text-red-600">{stats.lowStockProducts}</div>
            <p className="text-sm text-muted-foreground mt-2 font-medium">
              Products below minimum threshold
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Deliveries</CardTitle>
            <div className="p-2 bg-purple-500/10 rounded-lg text-purple-600">
              <Truck className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.pendingDeliveries}</div>
            <p className="text-sm text-muted-foreground mt-2 font-medium">
              Pending deliveries to assign
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-none shadow-md shadow-black/5">
          <CardHeader>
            <CardTitle>Revenue Overview</CardTitle>
            <CardDescription>Monthly revenue performance for the current year</CardDescription>
          </CardHeader>
          <CardContent className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.monthlyRevenue} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}} tickFormatter={(value) => `$${value/1000}k`} />
                <Tooltip 
                  cursor={{fill: 'hsl(var(--muted)/0.5)'}}
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                  formatter={(value: number) => [formatCurrency(value), 'Revenue']}
                />
                <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={50} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader>
            <CardTitle>Recent Orders</CardTitle>
            <CardDescription>Latest orders needing attention</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-5">
              {stats.recentOrders.slice(0, 5).map(order => (
                <div key={order.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${
                      order.status === 'pending' ? 'bg-amber-100 text-amber-600' :
                      order.status === 'approved' ? 'bg-emerald-100 text-emerald-600' :
                      'bg-slate-100 text-slate-600'
                    }`}>
                      <ShoppingCart className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{order.shopName}</p>
                      <p className="text-xs text-muted-foreground">{order.orderNumber}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">{formatCurrency(order.total)}</p>
                    <Badge variant={order.status === 'pending' ? 'outline' : 'secondary'} className="mt-1 text-[10px] uppercase">
                      {order.status}
                    </Badge>
                  </div>
                </div>
              ))}
              {stats.recentOrders.length === 0 && (
                <div className="text-center py-8 text-muted-foreground flex flex-col items-center">
                  <AlertCircle className="h-8 w-8 mb-2 opacity-20" />
                  <p>No recent orders</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ShopDashboard() {
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <div className="bg-primary/5 border border-primary/20 rounded-2xl p-8">
        <h1 className="text-3xl font-display font-bold text-primary mb-2">Welcome to DistriHub, {user?.name}</h1>
        <p className="text-lg text-muted-foreground">Browse our catalog to place new orders and track your deliveries.</p>
      </div>
      {/* Generic placeholder for non-admin roles - real apps would have specific KPIs here too */}
      <div className="text-center py-20 text-muted-foreground">
        <Store className="h-16 w-16 mx-auto mb-4 opacity-20" />
        <h2 className="text-xl font-medium">Your Dashboard is ready</h2>
        <p>Use the sidebar to navigate to Products and Orders.</p>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  
  if (user?.role === 'admin') {
    return <AdminDashboard />;
  }
  
  return <ShopDashboard />;
}
