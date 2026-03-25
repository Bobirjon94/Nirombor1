import { useState } from "react";
import { useGetTopProducts, useGetTopShops, useGetSalesReport, useGetFinancialReport, useGetAgentPerformance } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DollarSign, TrendingUp, ShoppingBag, Store, Users, Target } from "lucide-react";

export default function Reports() {
  const [timeRange, setTimeRange] = useState("month");
  
  const from = timeRange === "week" ? new Date(Date.now() - 7*24*60*60*1000).toISOString() : 
               timeRange === "month" ? new Date(Date.now() - 30*24*60*60*1000).toISOString() : undefined;

  const { data: salesData } = useGetSalesReport({ from, groupBy: timeRange === "week" ? 'day' : 'day' });
  const { data: financeData } = useGetFinancialReport({ from });
  const { data: topProducts } = useGetTopProducts({ from, limit: 5 });
  const { data: topShops } = useGetTopShops({ from, limit: 5 });
  const { data: agentPerf } = useGetAgentPerformance({ from });

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val || 0);

  const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Tahlil va hisobotlar</h1>
          <p className="text-muted-foreground">Biznesingiz ko'rsatkichlarini chuqur o'rganing.</p>
        </div>
        <Tabs value={timeRange} onValueChange={setTimeRange}>
          <TabsList className="bg-muted">
            <TabsTrigger value="week">So'nggi 7 kun</TabsTrigger>
            <TabsTrigger value="month">So'nggi 30 kun</TabsTrigger>
            <TabsTrigger value="all">Barcha vaqt</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center"><DollarSign className="h-4 w-4 mr-2 text-primary"/> Umumiy daromad</CardTitle>
          </CardHeader>
          <CardContent><div className="text-3xl font-bold font-display">{formatCurrency(financeData?.totalRevenue || 0)}</div></CardContent>
        </Card>
        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center"><TrendingUp className="h-4 w-4 mr-2 text-emerald-500"/> Yalpi foyda</CardTitle>
          </CardHeader>
          <CardContent><div className="text-3xl font-bold font-display text-emerald-600">{formatCurrency(financeData?.grossProfit || 0)}</div></CardContent>
        </Card>
        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center"><ShoppingBag className="h-4 w-4 mr-2 text-blue-500"/> Umumiy buyurtmalar</CardTitle>
          </CardHeader>
          <CardContent><div className="text-3xl font-bold font-display">{financeData?.totalOrders || 0}</div></CardContent>
        </Card>
        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center"><Target className="h-4 w-4 mr-2 text-purple-500"/> O'rtacha buyurtma qiymati</CardTitle>
          </CardHeader>
          <CardContent><div className="text-3xl font-bold font-display">{formatCurrency(financeData?.averageOrderValue || 0)}</div></CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader><CardTitle>Sotuv tendentsiyasi</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={salesData?.data || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}} />
                <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}} tickFormatter={v => `$${v/1000}k`} />
                <Tooltip contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                <Line yAxisId="left" type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={3} dot={false} activeDot={{r: 6}} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader><CardTitle>Brendlar bo'yicha daromad</CardTitle></CardHeader>
          <CardContent className="h-[300px] flex items-center justify-center">
            {financeData?.revenueByBrand && financeData.revenueByBrand.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={financeData.revenueByBrand}
                    cx="50%" cy="50%" innerRadius={80} outerRadius={110} paddingAngle={5}
                    dataKey="revenue" nameKey="brandName" label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {financeData.revenueByBrand.map((_, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted-foreground">Ma'lumot mavjud emas</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader><CardTitle>Eng ko'p sotilgan mahsulotlar</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topProducts || []} layout="vertical" margin={{top: 5, right: 30, left: 20, bottom: 5}}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))'}} />
                <YAxis dataKey="productName" type="category" width={100} axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--foreground))', fontSize: 12}} />
                <Tooltip formatter={(v: number) => v + " dona"} cursor={{fill: 'hsl(var(--muted)/0.5)'}} />
                <Bar dataKey="totalSold" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-none shadow-md shadow-black/5">
          <CardHeader><CardTitle>Eng yaxshi do'konlar</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-4">
              {topShops?.map((shop, i) => (
                <div key={shop.shopId} className="flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">{i + 1}</div>
                    <div>
                      <h4 className="font-semibold text-sm">{shop.shopName}</h4>
                      <p className="text-xs text-muted-foreground">{shop.totalOrders} buyurtmalar</p>
                    </div>
                  </div>
                  <div className="text-right font-bold text-foreground">
                    {formatCurrency(shop.totalRevenue)}
                  </div>
                </div>
              ))}
              {!topShops?.length && <p className="text-center py-4 text-muted-foreground">Do'kon ma'lumotlari mavjud emas</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 border-none shadow-md shadow-black/5">
          <CardHeader><CardTitle>Agent samaradorligi</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Agent</th>
                    <th className="px-4 py-3 text-center">Boshqariladigan do'konlar</th>
                    <th className="px-4 py-3 text-center">Bajarilgan buyurtmalar</th>
                    <th className="px-4 py-3 text-right">Umumiy daromad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {agentPerf?.map(agent => (
                    <tr key={agent.agentId}>
                      <td className="px-4 py-3 font-medium flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground"/> {agent.agentName}</td>
                      <td className="px-4 py-3 text-center">{agent.totalShops}</td>
                      <td className="px-4 py-3 text-center">{agent.totalOrders}</td>
                      <td className="px-4 py-3 text-right font-bold text-primary">{formatCurrency(agent.totalRevenue)}</td>
                    </tr>
                  ))}
                  {!agentPerf?.length && <tr><td colSpan={4} className="text-center py-6 text-muted-foreground">Agent ma'lumotlari mavjud emas</td></tr>}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
