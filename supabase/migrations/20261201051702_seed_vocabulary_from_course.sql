insert into public.vocabulary (hanzi,pinyin,thai,example,translation,note)
select card.key,card.value->>'pinyin',card.value->>'thai',nullif(card.value->>'example',''),
  nullif(card.value->>'translation',''),card.value->>'note'
from public.learning_editions ed
cross join lateral jsonb_each(ed.payload->'nodes') card
where ed.slug='thai-ren-01'
on conflict(hanzi) do nothing;
