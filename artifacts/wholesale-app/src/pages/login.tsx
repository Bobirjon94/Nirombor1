import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Boxes, Loader2 } from "lucide-react";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [_, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  
  const loginMutation = useLogin({
    mutation: {
      onSuccess: (data: any) => {
        if (data?.token) {
          localStorage.setItem("auth_token", data.token);
        }
        window.location.href = "/";
      },
      onError: (error) => {
        toast({
          title: "Kirish muvaffaqiyatsiz tugadi",
          description: error.message || "Noto'g'ri ma'lumotlar. Iltimos qaytadan urunib ko'ring.",
          variant: "destructive"
        });
      }
    }
  });

  useEffect(() => {
    if (isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  if (isAuthenticated) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    loginMutation.mutate({ data: { username, password } });
  };

  return (
    <div className="min-h-screen w-full flex bg-background">
      {/* Left side - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-card relative z-10 shadow-2xl">
        <div className="w-full max-w-md space-y-8 animate-in slide-in-from-bottom-4 duration-500 fade-in">
          
          <div className="flex flex-col items-center sm:items-start text-center sm:text-left">
            <div className="inline-flex bg-primary/10 text-primary p-3 rounded-2xl mb-6 ring-1 ring-primary/20">
              <Boxes className="w-10 h-10" />
            </div>
            <h1 className="text-4xl font-display font-bold tracking-tight text-foreground">
              Xush kelibsiz
            </h1>
            <p className="mt-2 text-muted-foreground text-lg">
              DistriHub Ulgurji Tizimiga kiring
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6 mt-8">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-sm font-medium">Foydalanuvchi nomi</Label>
                <Input 
                  id="username"
                  type="text" 
                  placeholder="admin, shop_user..." 
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-12 text-base px-4 rounded-xl bg-muted/50 border-transparent focus:bg-background transition-colors"
                  required
                />
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-sm font-medium">Parol</Label>
                </div>
                <Input 
                  id="password"
                  type="password" 
                  placeholder="••••••••" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 text-base px-4 rounded-xl bg-muted/50 border-transparent focus:bg-background transition-colors"
                  required
                />
              </div>
            </div>

            <Button 
              type="submit" 
              className="w-full h-12 text-base font-semibold rounded-xl bg-primary hover:bg-primary/90 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all hover:-translate-y-0.5"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? (
                <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Kirilmoqda...</>
              ) : "Kirish"}
            </Button>
            
            <div className="mt-6 text-center text-sm text-muted-foreground bg-muted/50 p-4 rounded-xl border border-border/50">
              <p className="font-semibold mb-1">Demo hisoblar:</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <span>Admin: <code className="bg-background px-1 py-0.5 rounded">admin</code></span>
                <span>Do'kon: <code className="bg-background px-1 py-0.5 rounded">shop1</code></span>
                <span>Agent: <code className="bg-background px-1 py-0.5 rounded">agent1</code></span>
                <span>Haydovchi: <code className="bg-background px-1 py-0.5 rounded">driver1</code></span>
              </div>
              <p className="mt-2 opacity-70">(Parollar: admin123 / shop123 / agent123 / driver123)</p>
            </div>
          </form>
        </div>
      </div>
      
      {/* Right side - Image */}
      <div className="hidden lg:block lg:w-1/2 relative bg-zinc-950 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-tr from-primary/20 to-transparent z-10 mix-blend-overlay" />
        <img 
          src={`${import.meta.env.BASE_URL}images/login-bg.png`}
          alt="Enterprise Warehouse" 
          className="w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent z-20" />
        <div className="absolute bottom-12 left-12 right-12 z-30">
          <h2 className="text-3xl font-display font-bold text-white mb-2">Ta'minot zanjiringizni soddalashtiring</h2>
          <p className="text-zinc-300 text-lg max-w-lg">Real vaqtda inventarni boshqaring, buyurtmalarni tasdiqlang va yetkazib berishni kuzating</p>
        </div>
      </div>
    </div>
  );
}
