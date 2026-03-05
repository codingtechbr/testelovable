import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dumbbell, CreditCard, Calendar, LogOut, CheckCircle, AlertCircle, Clock } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Student = Tables<"students">;
type Payment = Tables<"payments">;
type Workout = Tables<"workouts">;

const DAY_LABELS: Record<string, string> = {
  segunda: "Segunda", terca: "Terça", quarta: "Quarta",
  quinta: "Quinta", sexta: "Sexta", sabado: "Sábado", domingo: "Domingo",
};

/**
 * Painel do aluno - visualização de treinos, pagamentos e status
 */
export default function StudentDashboard() {
  const { user, signOut } = useAuth();
  const [student, setStudent] = useState<Student | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      // Busca dados do aluno
      const { data: studentData } = await supabase
        .from("students")
        .select("*")
        .eq("user_id", user.id)
        .single();

      if (studentData) {
        setStudent(studentData);

        // Busca pagamentos e treinos
        const [paymentsRes, workoutsRes] = await Promise.all([
          supabase.from("payments").select("*").eq("student_id", studentData.id).order("payment_date", { ascending: false }),
          supabase.from("workouts").select("*").eq("student_id", studentData.id).order("day_of_week"),
        ]);
        setPayments(paymentsRes.data || []);
        setWorkouts(workoutsRes.data || []);
      }
      setLoading(false);
    };

    fetchData();
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Dumbbell className="w-8 h-8 text-primary animate-pulse" />
      </div>
    );
  }

  if (!student) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4">
        <p className="text-muted-foreground">Seu perfil de aluno ainda não foi configurado pelo administrador.</p>
        <Button variant="outline" onClick={signOut}><LogOut className="w-4 h-4 mr-2" /> Sair</Button>
      </div>
    );
  }

  // Calcula próximo vencimento
  const today = new Date();
  const nextDue = new Date(today.getFullYear(), today.getMonth(), student.due_day);
  if (nextDue < today) nextDue.setMonth(nextDue.getMonth() + 1);

  // Verifica pagamento do mês atual
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const paidThisMonth = payments.some(p => p.reference_month === currentMonth);

  const statusDisplay = paidThisMonth
    ? { label: "Paga", icon: CheckCircle, class: "status-badge-pago" }
    : student.status === "vencido"
    ? { label: "Vencida", icon: AlertCircle, class: "status-badge-vencido" }
    : { label: "Pendente", icon: Clock, class: "status-badge-pendente" };

  // Agrupa treinos por dia
  const workoutsByDay = workouts.reduce<Record<string, Workout[]>>((acc, w) => {
    if (!acc[w.day_of_week]) acc[w.day_of_week] = [];
    acc[w.day_of_week].push(w);
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border px-4 sm:px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Dumbbell className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="font-heading text-lg font-bold">GymApp</h1>
            <p className="text-xs text-muted-foreground">Olá, {student.name}!</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={signOut}>
          <LogOut className="w-4 h-4 mr-2" /> Sair
        </Button>
      </header>

      <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
        {/* Status da mensalidade */}
        <Card className="glass-card glow-border animate-fade-in">
          <CardHeader>
            <CardTitle className="font-heading flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-primary" /> Mensalidade
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className={statusDisplay.class}>
                    <statusDisplay.icon className="w-3 h-3 mr-1" />
                    {statusDisplay.label}
                  </span>
                </div>
                <p className="text-2xl font-heading font-bold">R$ {Number(student.monthly_fee).toFixed(2)}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted-foreground flex items-center gap-1 justify-end">
                  <Calendar className="w-4 h-4" /> Próximo vencimento
                </p>
                <p className="font-heading font-semibold">{nextDue.toLocaleDateString("pt-BR")}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Histórico de pagamentos */}
        <Card className="glass-card animate-fade-in" style={{ animationDelay: "0.1s" }}>
          <CardHeader>
            <CardTitle className="font-heading text-base">Histórico de Pagamentos</CardTitle>
          </CardHeader>
          <CardContent>
            {payments.length > 0 ? (
              <div className="space-y-2">
                {payments.slice(0, 6).map(p => (
                  <div key={p.id} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                    <div>
                      <p className="text-sm font-medium">Ref: {p.reference_month}</p>
                      <p className="text-xs text-muted-foreground">{new Date(p.payment_date).toLocaleDateString("pt-BR")}</p>
                    </div>
                    <span className="font-heading font-semibold text-success">R$ {Number(p.amount).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-4">Nenhum pagamento registrado</p>
            )}
          </CardContent>
        </Card>

        {/* Ficha de treino */}
        <Card className="glass-card animate-fade-in" style={{ animationDelay: "0.2s" }}>
          <CardHeader>
            <CardTitle className="font-heading flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-primary" /> Ficha de Treino
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(workoutsByDay).length > 0 ? (
              <div className="space-y-4">
                {Object.entries(workoutsByDay).map(([day, dayWorkouts]) => (
                  <div key={day} className="space-y-2">
                    <h4 className="text-sm font-heading font-semibold text-primary">
                      {DAY_LABELS[day] || day}
                    </h4>
                    {dayWorkouts.map(w => (
                      <div key={w.id} className="pl-4 border-l-2 border-primary/30 py-2">
                        <p className="font-medium text-sm">{w.title}</p>
                        {w.description && (
                          <p className="text-xs text-muted-foreground mt-1 whitespace-pre-line">{w.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-4">Nenhum treino cadastrado ainda</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
