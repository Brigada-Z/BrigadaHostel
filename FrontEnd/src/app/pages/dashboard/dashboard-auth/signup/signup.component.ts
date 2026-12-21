import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  noWhitespaceValidator,
  customEmailValidator,
  dniValidator,
  passwordStrengthValidator,
  passwordMatchValidator
} from '../../../../validators/custom-validators';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule, FormsModule],
  templateUrl: './signup.component.html',
  styleUrl: './signup.component.css'
})
export class SignupComponent {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private http = inject(HttpClient);

  isSubmitted = false;
  isRegistered = false;
  isLoading = false;
  requiresEmailVerification = false;
  verificationCode = '';
  authError = '';
  private readonly authUrl = `${environment.apiUrl}/auth`;

  signupForm: FormGroup = this.fb.group(
    {
      firstName: ['', [Validators.required, Validators.minLength(2), noWhitespaceValidator()]],
      lastName: ['', [Validators.required, Validators.minLength(2), noWhitespaceValidator()]],
      dni: ['', [Validators.required, dniValidator()]],
      email: ['', [Validators.required, Validators.email, customEmailValidator()]],
      password: ['', [Validators.required, Validators.minLength(10), passwordStrengthValidator()]],
      confirmPassword: ['', [Validators.required]],
      acceptTerms: [false, [Validators.requiredTrue]]
    },
    {
      validators: [passwordMatchValidator('password', 'confirmPassword')]
    }
  );

  // Getter para acceso directo a los controles
  get f() {
    return this.signupForm.controls;
  }

  async onSubmit(): Promise<void> {
    this.isSubmitted = true;

    if (this.signupForm.invalid) {
      this.signupForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.authError = '';
    try {
      if (this.requiresEmailVerification) {
        await firstValueFrom(this.http.post(`${this.authUrl}/verify-email/`, {
          email: this.f['email'].value.trim().toLowerCase(), code: this.verificationCode,
        }));
        this.isRegistered = true;
        this.cdr.markForCheck();
        setTimeout(() => this.router.navigate(['/auth/login']), 1500);
        return;
      }
      const form = this.signupForm.getRawValue();
      await firstValueFrom(this.http.post(`${this.authUrl}/register/`, {
        nombre: form.firstName.trim(), apellido: form.lastName.trim(),
        email: form.email.trim().toLowerCase(), password: form.password,
      }));
      this.requiresEmailVerification = true;
      this.verificationCode = '';
    } catch (error: any) {
      this.authError = error?.error?.error || 'No se pudo completar el registro. Intenta nuevamente.';
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }
}
