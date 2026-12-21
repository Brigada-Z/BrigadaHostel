import { Component, inject, ChangeDetectorRef, AfterViewInit } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { DashboardService, UserRole } from '../../../../services/dashboard.service';
import { noWhitespaceValidator } from '../../../../validators/custom-validators';
import { environment } from '../../../../../environments/environment';

declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void;
      renderButton: (element: HTMLElement, options: Record<string, string>) => void;
    } } };
  }
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements AfterViewInit {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private dashboardService = inject(DashboardService);
  private cdr = inject(ChangeDetectorRef);
  private http = inject(HttpClient);

  selectedRole: UserRole = 'admin';
  isSubmitted = false;
  loginError: string | null = null;
  isLoading = false;

  loginForm: FormGroup = this.fb.group({
    username: ['', [Validators.required, Validators.minLength(3), noWhitespaceValidator()]],
    password: ['', [Validators.required, Validators.minLength(10)]],
    rememberMe: [false]
  });

  // Getter para acceso rápido a controles desde el template
  get f() {
    return this.loginForm.controls;
  }

  selectRole(role: UserRole): void {
    this.selectedRole = role;
    this.loginForm.patchValue({ username: '', password: '' });
  }

  ngAfterViewInit(): void {
    const renderGoogleButton = () => {
      const google = window.google?.accounts.id;
      const host = document.getElementById('google-signin-button');
      if (!google || !host || !environment.googleClientId) return false;
      google.initialize({ client_id: environment.googleClientId, callback: ({ credential }) => void this.loginWithGoogle(credential) });
      google.renderButton(host, { theme: 'outline', size: 'large', text: 'continue_with', width: '320' });
      return true;
    };
    if (renderGoogleButton()) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (renderGoogleButton() || tries >= 30) clearInterval(timer);
    }, 200);
  }

  private async loginWithGoogle(credential: string): Promise<void> {
    this.loginError = null;
    try {
      const result: any = await firstValueFrom(this.http.post(`${environment.apiUrl}/auth/google/`, { credential }));
      const role: UserRole = result.usuario.rol === 'admin' ? 'admin' : 'usuario';
      this.dashboardService.setRole(role);
      this.router.navigate([role === 'admin' ? '/dashboard/admin/resumen' : '/dashboard/usuario/resumen']);
    } catch (error: any) {
      this.loginError = error?.error?.error || error?.error?.message || 'No se pudo iniciar sesión con Google.';
      this.cdr.markForCheck();
    }
  }

  async onSubmit(): Promise<void> {
    this.isSubmitted = true;
    this.loginError = null;

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    try {
      const credentials = this.loginForm.getRawValue();
      const result: any = await firstValueFrom(this.http.post(`${environment.apiUrl}/auth/login/`, {
        email: credentials.username.trim().toLowerCase(), password: credentials.password,
      }));
      const role: UserRole = result.usuario.rol === 'admin' ? 'admin' : 'usuario';
      this.dashboardService.setRole(role);
      this.router.navigate([role === 'admin' ? '/dashboard/admin/resumen' : '/dashboard/usuario/resumen']);
    } catch (error: any) {
      this.loginError = error?.error?.error || 'No se pudo iniciar sesión. Revisa el correo y la contraseña.';
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }
}
