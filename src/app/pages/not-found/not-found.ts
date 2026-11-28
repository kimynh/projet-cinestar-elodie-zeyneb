import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

// Page affichée pour une adresse qui n'existe pas
@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  templateUrl: './not-found.html',
  styleUrl: './not-found.scss',
})
export class NotFound {}
