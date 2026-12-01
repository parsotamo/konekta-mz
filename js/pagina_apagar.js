// Liga o formulário de site/apagar-conta/ à lógica de apagar.js.

import { apagarConta } from './apagar.js'
import { SUPABASE_URL, SUPABASE_CHAVE, CONTACTO } from './configuracao.js'

const formulario = document.getElementById('formulario')
const botao = document.getElementById('apagar')
const mensagem = document.getElementById('mensagem')
const feito = document.getElementById('feito')

function mostrar(texto) {
  mensagem.textContent = texto
  mensagem.hidden = false
  mensagem.focus()
}

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault()
  mensagem.hidden = true
  botao.disabled = true
  const textoDoBotao = botao.textContent
  botao.textContent = 'A apagar…'

  const campos = new FormData(formulario)
  const resultado = await apagarConta(
    {
      email: campos.get('email'),
      palavraPasse: campos.get('palavra-passe'),
      confirmacao: campos.get('confirmacao'),
    },
    { url: SUPABASE_URL, chave: SUPABASE_CHAVE, contacto: CONTACTO },
  )

  botao.disabled = false
  botao.textContent = textoDoBotao
  if (resultado.ok) {
    formulario.reset()
    formulario.hidden = true
    feito.hidden = false
    feito.focus()
  } else {
    mostrar(resultado.mensagem)
  }
})
