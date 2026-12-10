// Auxiliares comuns aos testes ponta a ponta.
import type { Page } from '@playwright/test'

/** Hardware simulado (LAUNCHERVI_SIMULAR_HW): a placa desta máquina de desenvolvimento. */
export const HW_RTX_3060 = {
  gpu: 'NVIDIA GeForce RTX 3060',
  fabricante: 'nvidia',
  vramGb: 12,
  avx2: true,
  ramGb: 32
}

/** O cartão de um projeto na tela inicial (o botão da capa tem o nome do projeto). */
export const cartao = (janela: Page, nome: string) =>
  janela
    .locator('article.cartao-projeto')
    .filter({ has: janela.getByRole('button', { name: nome, exact: true }) })
