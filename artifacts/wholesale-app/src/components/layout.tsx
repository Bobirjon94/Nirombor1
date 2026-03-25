import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Truck, 
  Users, 
  Store, 
  LogOut, 
  Menu,
  BarChart3,
  Tags,
  Boxes
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface NavItem {
  title: string;
  href: string;
  icon: React.ElementType;
  roles: string[];
}

const navItems: NavItem[] = [
  // Admin & Generic Dashboards
  { title: "Boshqaruv paneli", href: "/", icon: LayoutDashboard, roles: ["admin", "shop", "agent", "delivery"] },
  
  // Admin specific
  { title: "Buyurtmalar", href: "/orders", icon: ShoppingCart, roles: ["admin", "agent"] },
  { title: "Mahsulotlar", href: "/products", icon: Package, roles: ["admin"] },
  { title: "Ombor", href: "/inventory", icon: Boxes, roles: ["admin"] },
  { title: "Do'konlar", href: "/shops", icon: Store, roles: ["admin", "agent"] },
  { title: "Yetkazib berish", href: "/deliveries", icon: Truck, roles: ["admin"] },
  { title: "Aksiyalar", href: "/promotions", icon: Tags, roles: ["admin"] },
  { title: "Foydalanuvchilar", href: "/users", icon: Users, roles: ["admin"] },
  { title: "Hisobotlar", href: "/reports", icon: BarChart3, roles: ["admin"] },
  
  // Shop specific
  { title: "Katalogni ko'rish", href: "/catalog", icon: Package, roles: ["shop"] },
  { title: "Mening buyurtmalarim", href: "/my-orders", icon: ShoppingCart, roles: ["shop"] },
  
  // Delivery specific
  { title: "Mening yo'nalishlarim", href: "/my-routes", icon: Truck, roles: ["delivery"] },
];

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();

  if (!user) return <>{children}</>;

  const filteredNavItems = navItems.filter(item => item.roles.includes(user.role));

  const NavContent = () => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground">
      <div className="p-6 flex items-center gap-3 border-b border-sidebar-border">
        <div className="bg-primary text-primary-foreground p-2 rounded-xl shadow-lg shadow-primary/20">
          <Boxes className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-display font-bold text-xl leading-none">DistriHub</h1>
          <p className="text-xs text-sidebar-foreground/60 font-medium">Ulgurji Tizim</p>
        </div>
      </div>
      
      <div className="flex-1 py-6 px-4 space-y-1 overflow-y-auto">
        <div className="px-2 mb-2 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/40">
          Menyu
        </div>
        {filteredNavItems.map((item) => {
          const isActive = location === item.href || (location.startsWith(item.href) && item.href !== '/');
          const Icon = item.icon;
          return (
            <Link 
              key={item.href} 
              href={item.href}
              className={`
                flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group relative overflow-hidden
                ${isActive 
                  ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium shadow-md shadow-black/10" 
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }
              `}
            >
              <Icon className={`h-5 w-5 ${isActive ? "text-white" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground/80"} transition-colors`} />
              <span>{item.title}</span>
              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-white rounded-r-full" />
              )}
            </Link>
          );
        })}
      </div>

      <div className="p-4 border-t border-sidebar-border bg-black/10">
        <div className="flex items-center gap-3 mb-4 px-2">
          <Avatar className="h-10 w-10 border border-sidebar-border bg-sidebar-accent">
            <AvatarFallback className="bg-primary/20 text-primary">{user.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-white">{user.name}</p>
            <p className="text-xs text-sidebar-foreground/60 capitalize truncate">{user.role}</p>
          </div>
        </div>
        <Button 
          variant="ghost" 
          className="w-full justify-start text-sidebar-foreground/70 hover:text-destructive hover:bg-destructive/10"
          onClick={logout}
        >
          <LogOut className="h-4 w-4 mr-2" />
          Chiqish
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex">
      {/* Desktop Sidebar */}
      <div className="hidden lg:flex w-72 flex-col fixed inset-y-0 z-50">
        <NavContent />
      </div>

      {/* Main Content */}
      <div className="flex-1 lg:pl-72 flex flex-col min-h-screen">
        {/* Mobile Header */}
        <header className="lg:hidden h-16 bg-white border-b border-border flex items-center justify-between px-4 sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <div className="bg-primary text-primary-foreground p-1.5 rounded-lg">
              <Boxes className="h-5 w-5" />
            </div>
            <h1 className="font-display font-bold text-lg">DistriHub</h1>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-72 border-r-0">
              <NavContent />
            </SheetContent>
          </Sheet>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 animate-in fade-in duration-300">
          {children}
        </main>
      </div>
    </div>
  );
}
