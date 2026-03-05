import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Users, DollarSign, AlertTriangle, TrendingUp,
  Plus, Trash2, Edit, CreditCard, Dumbbell, LogOut
} from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Student = Tables<"students">;
type Payment = Tables<"payments">;
type Workout = Tables<"workouts">;

const DAYS = ["segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo"];
const DAY_LABELS: Record<string, string> = {
  segunda: "Segunda", terca: "Terça", quarta: "Quarta",
  quinta: "Quinta", sexta: "Sexta", sabado: "Sábado", domingo: "Domingo",
};

/**
 * Painel administrativo completo
 */
export default function AdminDashboard() {
  const { signOut } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tab, setTab] = useState<"alunos" | "pagamentos" | "treinos">("alunos");
  const [loading, setLoading] = useState(true);

  // Forms
  const [studentForm, setStudentForm] = useState({ name: "", email: "", phone: "", monthly_fee: "99.90", due_day: "10" });
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentDialogOpen, setStudentDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ student_id: "", amount: "", reference_month: "" });
  const [workoutDialogOpen, setWorkoutDialogOpen] = useState(false);
  const [workoutForm, setWorkoutForm] = useState({ student_id: "", title: "", description: "", day_of_week: "segunda" });
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [selectedStudentWorkouts, setSelectedStudentWorkouts] = useState<string>("");

  // Carrega dados
  const fetchData = async () => {
    setLoading(true);
    const [studentsRes, paymentsRes, workoutsRes] = await Promise.all([
      supabase.from("students").select("*").order("name"),
      supabase.from("payments").select("*").order("payment_date", { ascending: false }),
      supabase.from("workouts").select("*").order("day_of_week"),
    ]);
    setStudents(studentsRes.data || []);
    setPayments(paymentsRes.data || []);
    setWorkouts(workoutsRes.data || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  // Marca alunos vencidos automaticamente
  useEffect(() => {
    const today = new Date();
    students.forEach(async (s) => {
      if (s.status === "ativo") {
        const dueDate = new Date(today.getFullYear(), today.getMonth(), s.due_day);
        if (today > dueDate) {
          // Verifica se pagou este mês
          const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
          const paid = payments.some(p => p.student_id === s.id && p.reference_month === monthKey);
          if (!paid) {
            await supabase.from("students").update({ status: "vencido" }).eq("id", s.id);
          }
        }
      }
    });
  }, [students, payments]);

  // Stats
  const totalAlunos = students.length;
  const alunosAtivos = students.filter(s => s.status === "ativo").length;
  const inadimplentes = students.filter(s => s.status === "vencido").length;
  const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const receitaMensal = payments
    .filter(p => p.reference_month === currentMonth)
    .reduce((acc, p) => acc + Number(p.amount), 0);

  // CRUD Alunos
  const handleSaveStudent = async () => {
    try {
      if (editingStudent) {
        const { error } = await supabase.from("students").update({
          name: studentForm.name,
          email: studentForm.email,
          phone: studentForm.phone,
          monthly_fee: parseFloat(studentForm.monthly_fee),
          due_day: parseInt(studentForm.due_day),
        }).eq("id", editingStudent.id);
        if (error) throw error;
        toast.success("Aluno atualizado!");
      } else {
        // Cria auth user para o aluno (simplificado - admin cria conta)
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: studentForm.email,
          password: "temp123456", // Senha temporária
          options: { data: { name: studentForm.name } },
        });
        if (authError) throw authError;
        if (authData.user) {
          const { error } = await supabase.from("students").insert({
            user_id: authData.user.id,
            name: studentForm.name,
            email: studentForm.email,
            phone: studentForm.phone,
            monthly_fee: parseFloat(studentForm.monthly_fee),
            due_day: parseInt(studentForm.due_day),
          });
          if (error) throw error;
        }
        toast.success("Aluno criado com sucesso!");
      }
      setStudentDialogOpen(false);
      setEditingStudent(null);
      setStudentForm({ name: "", email: "", phone: "", monthly_fee: "99.90", due_day: "10" });
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir este aluno?")) return;
    const { error } = await supabase.from("students").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Aluno excluído!"); fetchData(); }
  };

  const openEditStudent = (s: Student) => {
    setEditingStudent(s);
    setStudentForm({
      name: s.name, email: s.email, phone: s.phone || "",
      monthly_fee: String(s.monthly_fee), due_day: String(s.due_day),
    });
    setStudentDialogOpen(true);
  };

  // Pagamentos
  const handleSavePayment = async () => {
    try {
      const { error } = await supabase.from("payments").insert({
        student_id: paymentForm.student_id,
        amount: parseFloat(paymentForm.amount),
        reference_month: paymentForm.reference_month,
      });
      if (error) throw error;
      // Atualiza status do aluno para ativo
      await supabase.from("students").update({ status: "ativo" }).eq("id", paymentForm.student_id);
      toast.success("Pagamento registrado!");
      setPaymentDialogOpen(false);
      setPaymentForm({ student_id: "", amount: "", reference_month: "" });
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Treinos
  const handleSaveWorkout = async () => {
    try {
      const { error } = await supabase.from("workouts").insert({
        student_id: workoutForm.student_id,
        title: workoutForm.title,
        description: workoutForm.description,
        day_of_week: workoutForm.day_of_week,
      });
      if (error) throw error;
      toast.success("Treino adicionado!");
      setWorkoutDialogOpen(false);
      setWorkoutForm({ student_id: "", title: "", description: "", day_of_week: "segunda" });
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDeleteWorkout = async (id: string) => {
    const { error } = await supabase.from("workouts").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Treino removido!"); fetchData(); }
  };

  const filteredWorkouts = selectedStudentWorkouts
    ? workouts.filter(w => w.student_id === selectedStudentWorkouts)
    : workouts;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Dumbbell className="w-8 h-8 text-primary animate-pulse" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border px-4 sm:px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Dumbbell className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="font-heading text-lg font-bold">GymAdmin</h1>
            <p className="text-xs text-muted-foreground">Painel Administrativo</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={signOut}>
          <LogOut className="w-4 h-4 mr-2" /> Sair
        </Button>
      </header>

      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="stat-card animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10"><Users className="w-5 h-5 text-primary" /></div>
              <div>
                <p className="text-2xl font-heading font-bold">{totalAlunos}</p>
                <p className="text-xs text-muted-foreground">Total Alunos</p>
              </div>
            </div>
          </div>
          <div className="stat-card animate-fade-in" style={{ animationDelay: "0.1s" }}>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-success/10"><TrendingUp className="w-5 h-5 text-success" /></div>
              <div>
                <p className="text-2xl font-heading font-bold">{alunosAtivos}</p>
                <p className="text-xs text-muted-foreground">Ativos</p>
              </div>
            </div>
          </div>
          <div className="stat-card animate-fade-in" style={{ animationDelay: "0.2s" }}>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-destructive/10"><AlertTriangle className="w-5 h-5 text-destructive" /></div>
              <div>
                <p className="text-2xl font-heading font-bold">{inadimplentes}</p>
                <p className="text-xs text-muted-foreground">Inadimplentes</p>
              </div>
            </div>
          </div>
          <div className="stat-card animate-fade-in" style={{ animationDelay: "0.3s" }}>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-warning/10"><DollarSign className="w-5 h-5 text-warning" /></div>
              <div>
                <p className="text-2xl font-heading font-bold">R$ {receitaMensal.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">Receita Mensal</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-border pb-2">
          {(["alunos", "pagamentos", "treinos"] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "alunos" ? "Alunos" : t === "pagamentos" ? "Pagamentos" : "Treinos"}
            </button>
          ))}
        </div>

        {/* Tab: Alunos */}
        {tab === "alunos" && (
          <div className="space-y-4">
            <Dialog open={studentDialogOpen} onOpenChange={setStudentDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => { setEditingStudent(null); setStudentForm({ name: "", email: "", phone: "", monthly_fee: "99.90", due_day: "10" }); }}>
                  <Plus className="w-4 h-4 mr-2" /> Novo Aluno
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card border-border">
                <DialogHeader>
                  <DialogTitle className="font-heading">{editingStudent ? "Editar Aluno" : "Novo Aluno"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <Input placeholder="Nome" value={studentForm.name} onChange={e => setStudentForm(p => ({ ...p, name: e.target.value }))} className="bg-secondary" />
                  <Input placeholder="E-mail" type="email" value={studentForm.email} onChange={e => setStudentForm(p => ({ ...p, email: e.target.value }))} className="bg-secondary" disabled={!!editingStudent} />
                  <Input placeholder="Telefone" value={studentForm.phone} onChange={e => setStudentForm(p => ({ ...p, phone: e.target.value }))} className="bg-secondary" />
                  <Input placeholder="Mensalidade (R$)" type="number" value={studentForm.monthly_fee} onChange={e => setStudentForm(p => ({ ...p, monthly_fee: e.target.value }))} className="bg-secondary" />
                  <Input placeholder="Dia do vencimento" type="number" min="1" max="31" value={studentForm.due_day} onChange={e => setStudentForm(p => ({ ...p, due_day: e.target.value }))} className="bg-secondary" />
                  <Button className="w-full" onClick={handleSaveStudent}>Salvar</Button>
                </div>
              </DialogContent>
            </Dialog>

            <div className="grid gap-3">
              {students.map(s => (
                <Card key={s.id} className="glass-card">
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-heading font-semibold">{s.name}</h3>
                        <span className={s.status === "ativo" ? "status-badge-pago" : s.status === "vencido" ? "status-badge-vencido" : "status-badge-pendente"}>
                          {s.status}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">{s.email} · R$ {Number(s.monthly_fee).toFixed(2)} · Vence dia {s.due_day}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => openEditStudent(s)}><Edit className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteStudent(s.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {students.length === 0 && <p className="text-muted-foreground text-center py-8">Nenhum aluno cadastrado</p>}
            </div>
          </div>
        )}

        {/* Tab: Pagamentos */}
        {tab === "pagamentos" && (
          <div className="space-y-4">
            <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
              <DialogTrigger asChild>
                <Button><CreditCard className="w-4 h-4 mr-2" /> Registrar Pagamento</Button>
              </DialogTrigger>
              <DialogContent className="bg-card border-border">
                <DialogHeader>
                  <DialogTitle className="font-heading">Registrar Pagamento</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <Select value={paymentForm.student_id} onValueChange={v => {
                    const st = students.find(s => s.id === v);
                    setPaymentForm(p => ({ ...p, student_id: v, amount: st ? String(st.monthly_fee) : "" }));
                  }}>
                    <SelectTrigger className="bg-secondary"><SelectValue placeholder="Selecione o aluno" /></SelectTrigger>
                    <SelectContent>
                      {students.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input placeholder="Valor (R$)" type="number" value={paymentForm.amount} onChange={e => setPaymentForm(p => ({ ...p, amount: e.target.value }))} className="bg-secondary" />
                  <Input placeholder="Mês referência (YYYY-MM)" value={paymentForm.reference_month} onChange={e => setPaymentForm(p => ({ ...p, reference_month: e.target.value }))} className="bg-secondary" />
                  <Button className="w-full" onClick={handleSavePayment}>Registrar</Button>
                </div>
              </DialogContent>
            </Dialog>

            <div className="grid gap-3">
              {payments.map(p => {
                const student = students.find(s => s.id === p.student_id);
                return (
                  <Card key={p.id} className="glass-card">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <h3 className="font-heading font-semibold">{student?.name || "—"}</h3>
                        <p className="text-sm text-muted-foreground">Ref: {p.reference_month} · {new Date(p.payment_date).toLocaleDateString("pt-BR")}</p>
                      </div>
                      <span className="font-heading font-bold text-success">R$ {Number(p.amount).toFixed(2)}</span>
                    </CardContent>
                  </Card>
                );
              })}
              {payments.length === 0 && <p className="text-muted-foreground text-center py-8">Nenhum pagamento registrado</p>}
            </div>
          </div>
        )}

        {/* Tab: Treinos */}
        {tab === "treinos" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <Dialog open={workoutDialogOpen} onOpenChange={setWorkoutDialogOpen}>
                <DialogTrigger asChild>
                  <Button><Plus className="w-4 h-4 mr-2" /> Novo Treino</Button>
                </DialogTrigger>
                <DialogContent className="bg-card border-border">
                  <DialogHeader>
                    <DialogTitle className="font-heading">Novo Treino</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3">
                    <Select value={workoutForm.student_id} onValueChange={v => setWorkoutForm(p => ({ ...p, student_id: v }))}>
                      <SelectTrigger className="bg-secondary"><SelectValue placeholder="Selecione o aluno" /></SelectTrigger>
                      <SelectContent>
                        {students.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Input placeholder="Título (ex: Treino A - Peito e Tríceps)" value={workoutForm.title} onChange={e => setWorkoutForm(p => ({ ...p, title: e.target.value }))} className="bg-secondary" />
                    <Select value={workoutForm.day_of_week} onValueChange={v => setWorkoutForm(p => ({ ...p, day_of_week: v }))}>
                      <SelectTrigger className="bg-secondary"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {DAYS.map(d => <SelectItem key={d} value={d}>{DAY_LABELS[d]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Textarea placeholder="Descrição / exercícios" value={workoutForm.description} onChange={e => setWorkoutForm(p => ({ ...p, description: e.target.value }))} className="bg-secondary" />
                    <Button className="w-full" onClick={handleSaveWorkout}>Salvar</Button>
                  </div>
                </DialogContent>
              </Dialog>

              <Select value={selectedStudentWorkouts} onValueChange={setSelectedStudentWorkouts}>
                <SelectTrigger className="w-48 bg-secondary"><SelectValue placeholder="Filtrar por aluno" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {students.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3">
              {filteredWorkouts.map(w => {
                const student = students.find(s => s.id === w.student_id);
                return (
                  <Card key={w.id} className="glass-card">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">{DAY_LABELS[w.day_of_week] || w.day_of_week}</span>
                          <h3 className="font-heading font-semibold">{w.title}</h3>
                        </div>
                        <p className="text-sm text-muted-foreground">{student?.name} · {w.description || "Sem descrição"}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteWorkout(w.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
              {filteredWorkouts.length === 0 && <p className="text-muted-foreground text-center py-8">Nenhum treino cadastrado</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
