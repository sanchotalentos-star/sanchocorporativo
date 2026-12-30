-- Papel de supervisão (separado: um valor novo de enum só pode ser usado depois do commit).
alter type papel_agente add value if not exists 'supervisor' after 'gestor';
