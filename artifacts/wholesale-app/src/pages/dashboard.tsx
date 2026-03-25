import { useState, useEffect } from "react";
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
        <h1 className="text-3xl font-bold font-display text-foreground">Umumiy ko'rinish</h1>
        <p className="text-muted-foreground mt-1 text-lg">Xush kelibsiz. Bugungi yangiliklar.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Umumiy daromad</CardTitle>
            <div className="p-2 bg-primary/10 rounded-lg text-primary">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{formatCurrency(stats.totalRevenue)}</div>
            <p className={`text-sm mt-2 flex items-center font-medium ${stats.revenueGrowth >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              <TrendingUp className={`h-4 w-4 mr-1 ${stats.revenueGrowth < 0 && 'rotate-180'}`} />
              {Math.abs(stats.revenueGrowth)}% o'tgan oyga nisbatan
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Faol buyurtmalar</CardTitle>
            <div className="p-2 bg-blue-500/10 rounded-lg text-blue-600">
              <ShoppingCart className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.totalOrders}</div>
            <p className="text-sm text-muted-foreground mt-2 font-medium">
              <span className="text-amber-500 font-bold">{stats.pendingOrders}</span> tasdiqlash kutilmoqda
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ombor ogohlantirishlari</CardTitle>
            <div className="p-2 bg-red-500/10 rounded-lg text-red-600">
              <PackageOpen className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display text-red-600">{stats.lowStockProducts}</div>
            <p className="text-sm text-muted-foreground mt-2 font-medium">
              Minimal darajadan past mahsulotlar
            </p>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Yetkazib berish</CardTitle>
            <div className="p-2 bg-purple-500/10 rounded-lg text-purple-600">
              <Truck className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold font-display">{stats.pendingDeliveries}</div>
            <p className="text-sm text-muted-foreground mt-2 font-medium">
              Belgilanishi kutilayotgan yetkazib berishlar
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-none shadow-md shadow-black/5">
          <CardHeader>
            <CardTitle>Daromad umumiy ko'rinishi</CardTitle>
            <CardDescription>Joriy yil uchun oylik daromad ko'rsatkichi</CardDescription>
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
                  formatter={(value: number) => [formatCurrency(value), 'Daromad']}
                />
                <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={50} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader>
            <CardTitle>So'nggi buyurtmalar</CardTitle>
            <CardDescription>E'tibor talab qiladigan so'nggi buyurtmalar</CardDescription>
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
                      {order.status === 'pending' ? 'Kutilmoqda' : order.status === 'approved' ? 'Tasdiqlangan' : order.status}
                    </Badge>
                  </div>
                </div>
              ))}
              {stats.recentOrders.length === 0 && (
                <div className="text-center py-8 text-muted-foreground flex flex-col items-center">
                  <AlertCircle className="h-8 w-8 mb-2 opacity-20" />
                  <p>So'nggi buyurtmalar yo'q</p>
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
        <h1 className="text-3xl font-display font-bold text-primary mb-2">DistriHub'ga xush kelibsiz, {user?.name}</h1>
        <p className="text-lg text-muted-foreground">Yangi buyurtmalar berish uchun katalogimizni ko'ring va yetkazib berishlaringizni kuzating.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <a href="/catalog" className="block p-6 bg-card rounded-2xl border border-border hover:border-primary/50 hover:shadow-md transition-all group">
          <ShoppingCart className="h-8 w-8 text-primary mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-bold text-lg">Katalogni ko'rish</h3>
          <p className="text-sm text-muted-foreground mt-1">Ombordagi mahsulotlarni ko'ring va buyurtma bering</p>
        </a>
        <a href="/my-orders" className="block p-6 bg-card rounded-2xl border border-border hover:border-primary/50 hover:shadow-md transition-all group">
          <Store className="h-8 w-8 text-blue-500 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-bold text-lg">Mening buyurtmalarim</h3>
          <p className="text-sm text-muted-foreground mt-1">Buyurtmalaringiz holati va tarixi</p>
        </a>
        <a href="/inventory" className="block p-6 bg-card rounded-2xl border border-border hover:border-primary/50 hover:shadow-md transition-all group">
          <AlertCircle className="h-8 w-8 text-amber-500 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-bold text-lg">Asosiy Ombor</h3>
          <p className="text-sm text-muted-foreground mt-1">Ombordagi mahsulotlar zaxirasini ko'ring</p>
        </a>
      </div>
    </div>
  );
}

function DriverDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<{ assigned: number; inTransit: number; delivered: number } | null>(null);
  const [deliveries, setDeliveries] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem("auth_token");
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    
    fetch("/api/deliveries/my-stats", { headers })
      .then(r => r.json()).then(setStats).catch(() => {});
    
    fetch("/api/deliveries", { headers })
      .then(r => r.json()).then(d => setDeliveries(d.deliveries || [])).catch(() => {});
  }, [user?.id]);

  const activeDeliveries = deliveries.filter(d => d.status === 'assigned' || d.status === 'in_transit');

  return (
    <div className="space-y-6">
      <div className={`rounded-2xl p-8 ${stats?.assigned ? 'bg-amber-500/10 border border-amber-500/30' : 'bg-primary/5 border border-primary/20'}`}>
        <h1 className="text-3xl font-display font-bold mb-2">Salom, {user?.name}!</h1>
        {stats?.assigned ? (
          <p className="text-lg text-amber-700 font-semibold">
            🔔 Sizga {stats.assigned} ta yangi yetkazib berish tayinlangan!
          </p>
        ) : (
          <p className="text-lg text-muted-foreground">Barcha yetkazib berishlar bajarilgan. Yaxshi ish!</p>
        )}
      </div>

      {stats && (
        <div className="grid grid-cols-3 gap-4">
          <Card className="border-none shadow-md text-center p-6">
            <div className="text-3xl font-bold font-display text-amber-600">{stats.assigned}</div>
            <p className="text-sm text-muted-foreground mt-1">Tayinlangan</p>
          </Card>
          <Card className="border-none shadow-md text-center p-6">
            <div className="text-3xl font-bold font-display text-blue-600">{stats.inTransit}</div>
            <p className="text-sm text-muted-foreground mt-1">Yo'lda</p>
          </Card>
          <Card className="border-none shadow-md text-center p-6">
            <div className="text-3xl font-bold font-display text-emerald-600">{stats.delivered}</div>
            <p className="text-sm text-muted-foreground mt-1">Yetkazilgan</p>
          </Card>
        </div>
      )}

      {activeDeliveries.length > 0 && (
        <div>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" /> Faol yetkazib berishlar
          </h2>
          <div className="space-y-3">
            {activeDeliveries.map(d => (
              <Card key={d.id} className="border-none shadow-sm p-4 flex items-center justify-between">
                <div>
                  <p className="font-bold">{d.shopName}</p>
                  <p className="text-sm text-muted-foreground">{d.shopAddress}</p>
                  <p className="text-xs font-mono text-muted-foreground">#{d.orderNumber}</p>
                </div>
                <a href="/my-routes" className="text-primary text-sm font-semibold hover:underline flex items-center gap-1">
                  <Truck className="h-4 w-4" /> Ko'rish
                </a>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  
  if (user?.role === 'admin') return <AdminDashboard />;
  if (user?.role === 'delivery') return <DriverDashboard />;
  return <ShopDashboard />;
}
