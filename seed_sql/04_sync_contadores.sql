UPDATE ranking_canciones
SET votos_count = (
    SELECT COUNT(*)
    FROM ranking_votos
    WHERE ranking_votos.edicion_id = ranking_canciones.edicion_id
      AND ranking_votos.cancion_id = ranking_canciones.id
)
WHERE edicion_id = 1;
