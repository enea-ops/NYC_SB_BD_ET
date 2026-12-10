-- Seed: ingredient catalog with typical shelf life + starter recipe catalog
insert into public.ingredients(name, category, shelf_life_days, perishable, staple, emoji) values
  ('salt','spices',1095,false,true,'🧂'),
  ('black pepper','spices',1095,false,true,'🧂'),
  ('olive oil','pantry',540,false,true,'🫒'),
  ('butter','dairy',30,true,false,'🧈'),
  ('milk','dairy',7,true,false,'🥛'),
  ('eggs','dairy',28,true,false,'🥚'),
  ('cheddar cheese','dairy',28,true,false,'🧀'),
  ('parmesan','dairy',60,true,false,'🧀'),
  ('mozzarella','dairy',14,true,false,'🧀'),
  ('greek yogurt','dairy',14,true,false,'🥣'),
  ('cream cheese','dairy',21,true,false,'🧀'),
  ('bread','bakery',5,true,false,'🍞'),
  ('tortillas','bakery',14,true,false,'🌯'),
  ('pita','bakery',7,true,false,'🫓'),
  ('rice','grains',365,false,false,'🍚'),
  ('pasta','grains',365,false,false,'🍝'),
  ('rolled oats','grains',365,false,false,'🥣'),
  ('flour','grains',240,false,true,'🌾'),
  ('quinoa','grains',365,false,false,'🌾'),
  ('chicken breast','meat',2,true,false,'🍗'),
  ('ground beef','meat',2,true,false,'🥩'),
  ('salmon','seafood',2,true,false,'🐟'),
  ('bacon','meat',7,true,false,'🥓'),
  ('tofu','protein',7,true,false,'🧊'),
  ('canned chickpeas','pantry',730,false,false,'🥫'),
  ('black beans','pantry',730,false,false,'🥫'),
  ('lentils','pantry',365,false,false,'🫘'),
  ('peanut butter','pantry',180,false,false,'🥜'),
  ('honey','pantry',730,false,true,'🍯'),
  ('canned tomatoes','pantry',540,false,false,'🥫'),
  ('tomato sauce','pantry',540,false,false,'🥫'),
  ('soy sauce','pantry',730,false,true,'🥢'),
  ('garlic','produce',30,false,false,'🧄'),
  ('onion','produce',30,false,false,'🧅'),
  ('tomatoes','produce',5,true,false,'🍅'),
  ('spinach','produce',5,true,false,'🥬'),
  ('lettuce','produce',7,true,false,'🥬'),
  ('cucumber','produce',7,true,false,'🥒'),
  ('bell pepper','produce',7,true,false,'🫑'),
  ('carrots','produce',21,true,false,'🥕'),
  ('broccoli','produce',5,true,false,'🥦'),
  ('zucchini','produce',6,true,false,'🥒'),
  ('potatoes','produce',30,false,false,'🥔'),
  ('sweet potato','produce',21,false,false,'🍠'),
  ('avocado','produce',4,true,false,'🥑'),
  ('lemon','produce',21,true,false,'🍋'),
  ('bananas','fruit',5,true,false,'🍌'),
  ('apples','fruit',30,true,false,'🍎'),
  ('strawberries','fruit',4,true,false,'🍓'),
  ('blueberries','fruit',7,true,false,'🫐'),
  ('pears','fruit',7,true,false,'🍐'),
  ('mango','fruit',5,true,false,'🥭'),
  ('peas','frozen',240,false,false,'🫛'),
  ('corn','frozen',240,false,false,'🌽'),
  ('basil','produce',5,true,false,'🌿'),
  ('cilantro','produce',6,true,false,'🌿'),
  ('ginger','produce',21,true,false,'🫚'),
  ('hummus','deli',7,true,false,'🥙'),
  ('granola','pantry',120,false,false,'🥣'),
  ('ham','deli',5,true,false,'🍖'),
  ('cinnamon','spices',730,false,true,'🌰'),
  ('cumin','spices',730,false,true,'🌶️'),
  ('chili flakes','spices',730,false,true,'🌶️')
on conflict (name) do nothing;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Spinach & Cheddar Omelette', 'Fluffy eggs that rescue wilting spinach.', 'breakfast', array['adults','kids']::text[], 10, 1, '🍳', array['Whisk eggs with salt and pepper.','Wilt spinach in butter.','Pour in eggs, add cheddar, fold and serve.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('eggs','3'),('spinach','1 cup'),('cheddar cheese','1/4 cup'),('butter','1 tbsp'),('salt',''),('black pepper','')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Banana Oat Pancakes', 'Three-ingredient pancakes, perfect for spotty bananas.', 'breakfast', array['adults','kids','toddlers']::text[], 15, 2, '🥞', array['Mash bananas.','Blend with eggs and oats.','Cook small rounds in butter, 2 min per side.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('bananas','2 ripe'),('eggs','2'),('rolled oats','1/2 cup'),('butter','1 tsp'),('cinnamon','pinch')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Berry Yogurt Parfait', 'Layers of yogurt, berries and crunch.', 'breakfast', array['adults','kids']::text[], 5, 1, '🍓', array['Layer yogurt, berries and granola.','Drizzle with honey.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('greek yogurt','1 cup'),('strawberries','1/2 cup'),('blueberries','1/4 cup'),('granola','1/4 cup'),('honey','1 tsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Avocado Toast & Egg', 'Creamy avo on toast with a jammy egg.', 'breakfast', array['adults']::text[], 10, 1, '🥑', array['Toast bread.','Mash avocado with lemon, salt and chili flakes.','Top with a soft-boiled egg.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('bread','2 slices'),('avocado','1'),('eggs','1'),('lemon','1/2'),('salt',''),('chili flakes','')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Cinnamon Apple Oatmeal', 'Warm oats with soft cooked apple.', 'breakfast', array['adults','kids','toddlers']::text[], 12, 2, '🥣', array['Simmer oats in milk.','Stir in diced apple and cinnamon.','Cook 5 more minutes.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('rolled oats','1 cup'),('milk','2 cups'),('apples','1'),('cinnamon','1/2 tsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Chicken Caesar Wrap', 'Quick lunchbox hero.', 'lunch', array['adults','kids']::text[], 15, 2, '🌯', array['Cook and slice chicken.','Toss lettuce with parmesan and lemon.','Wrap it all in tortillas.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('chicken breast','1'),('tortillas','2'),('lettuce','2 cups'),('parmesan','2 tbsp'),('lemon','1/2'),('olive oil','1 tbsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Chickpea Salad Pita', 'No-cook, protein-packed pocket.', 'lunch', array['adults','kids']::text[], 10, 2, '🥙', array['Mash chickpeas with lemon and olive oil.','Mix in cucumber and tomato.','Stuff into pita with hummus.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('canned chickpeas','1 can'),('cucumber','1/2'),('tomatoes','1'),('lemon','1/2'),('pita','2'),('hummus','2 tbsp'),('olive oil','1 tbsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Grilled Cheese & Tomato Soup', 'The classic comfort combo.', 'lunch', array['adults','kids']::text[], 20, 2, '🧀', array['Simmer canned tomatoes with onion and garlic, blend.','Butter bread, fill with cheddar.','Griddle until golden.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('bread','4 slices'),('cheddar cheese','1 cup'),('butter','2 tbsp'),('canned tomatoes','1 can'),('onion','1/2'),('garlic','1 clove')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Quinoa Veggie Bowl', 'Use-it-up bowl for odds and ends.', 'lunch', array['adults']::text[], 25, 2, '🥗', array['Cook quinoa.','Roast bell pepper, zucchini and carrots.','Top with avocado and lemon.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('quinoa','1 cup'),('bell pepper','1'),('zucchini','1'),('carrots','2'),('avocado','1'),('lemon','1/2'),('olive oil','2 tbsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Ham & Cheese Pinwheels', 'Fun roll-ups for lunchboxes.', 'lunch', array['kids','toddlers']::text[], 10, 2, '🍥', array['Spread cream cheese on tortilla.','Layer ham and cheddar.','Roll tightly and slice.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('tortillas','2'),('cream cheese','2 tbsp'),('ham','4 slices'),('cheddar cheese','1/4 cup')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Garlic Butter Salmon & Broccoli', 'One-pan weeknight dinner.', 'dinner', array['adults','kids']::text[], 20, 2, '🐟', array['Heat oven to 200C.','Toss broccoli in oil, add salmon.','Top with garlic butter and lemon, roast 12 min.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('salmon','2 fillets'),('broccoli','1 head'),('butter','2 tbsp'),('garlic','2 cloves'),('lemon','1')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Spaghetti Bolognese', 'Family favourite, freezer-friendly.', 'dinner', array['adults','kids','toddlers']::text[], 35, 4, '🍝', array['Brown beef with onion, garlic and carrots.','Add tomato sauce and simmer 20 min.','Serve over pasta with parmesan.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('pasta','400 g'),('ground beef','500 g'),('onion','1'),('garlic','2 cloves'),('carrots','1'),('tomato sauce','1 jar'),('parmesan','')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Chicken Stir-Fry', 'Clear out the veg drawer in 20 min.', 'dinner', array['adults','kids']::text[], 20, 3, '🥢', array['Cook rice.','Stir-fry chicken, then bell pepper, broccoli and carrots.','Add soy sauce, ginger and garlic.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('chicken breast','2'),('rice','1 cup'),('bell pepper','1'),('broccoli','1 head'),('carrots','1'),('soy sauce','3 tbsp'),('ginger','1 inch'),('garlic','2 cloves')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Black Bean Tacos', 'Meatless Monday in 15 minutes.', 'dinner', array['adults','kids']::text[], 15, 3, '🌮', array['Warm black beans with cumin.','Char tortillas.','Top with avocado, tomato, cilantro and cheese.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('black beans','1 can'),('tortillas','6'),('avocado','1'),('tomatoes','1'),('cilantro','handful'),('cheddar cheese','1/2 cup'),('cumin','1 tsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Red Lentil Dahl', 'Cozy, cheap and pantry-friendly.', 'dinner', array['adults','kids','toddlers']::text[], 30, 4, '🍛', array['Saute onion, garlic and ginger.','Add lentils, canned tomatoes and water.','Simmer 20 min, finish with spinach. Serve with rice.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('lentils','1 cup'),('onion','1'),('garlic','3 cloves'),('ginger','1 inch'),('canned tomatoes','1 can'),('spinach','2 cups'),('rice','1 cup'),('cumin','1 tsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Tofu Veggie Fried Rice', 'Best with day-old rice.', 'dinner', array['adults']::text[], 20, 2, '🍚', array['Crisp cubed tofu.','Add peas, corn, carrots and rice.','Push aside, scramble eggs, toss with soy sauce.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('tofu','1 block'),('rice','2 cups cooked'),('peas','1/2 cup'),('corn','1/2 cup'),('carrots','1'),('eggs','2'),('soy sauce','2 tbsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Sheet-Pan Sweet Potato & Chicken', 'Hands-off dinner, toddler-friendly bites.', 'dinner', array['adults','kids','toddlers']::text[], 35, 3, '🍠', array['Cube sweet potato and chicken.','Toss with oil and cumin.','Roast at 200C for 25 min.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('chicken breast','2'),('sweet potato','2'),('zucchini','1'),('olive oil','2 tbsp'),('cumin','1 tsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Margherita Pita Pizzas', 'Kids build their own.', 'dinner', array['kids','toddlers','adults']::text[], 15, 4, '🍕', array['Spread tomato sauce on pita.','Top with mozzarella and tomato.','Bake 8 min, finish with basil.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('pita','4'),('tomato sauce','1/2 cup'),('mozzarella','1 cup'),('tomatoes','1'),('basil','few leaves')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Apple Slices & Peanut Butter', 'Crunchy, filling snack.', 'snack', array['adults','kids']::text[], 3, 1, '🍎', array['Slice apple.','Serve with peanut butter for dipping.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('apples','1'),('peanut butter','2 tbsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Veggie Sticks & Hummus', 'Crunchy rainbow plate.', 'snack', array['adults','kids','toddlers']::text[], 5, 2, '🥕', array['Cut carrots, cucumber and bell pepper into sticks.','Serve with hummus.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('carrots','2'),('cucumber','1'),('bell pepper','1'),('hummus','1/2 cup')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Frozen Yogurt Berry Bark', 'Make ahead freezer treat.', 'snack', array['kids','toddlers']::text[], 10, 4, '🫐', array['Spread yogurt on a lined tray.','Scatter berries and drizzle honey.','Freeze 2 hours, snap into pieces.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('greek yogurt','2 cups'),('blueberries','1/2 cup'),('strawberries','1/2 cup'),('honey','1 tbsp')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Mini Banana Muffins', 'Soft, lightly sweet toddler muffins.', 'snack', array['kids','toddlers']::text[], 25, 12, '🧁', array['Mash bananas with eggs and melted butter.','Fold in flour and oats.','Bake in mini tins 15 min at 180C.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('bananas','3'),('eggs','1'),('butter','3 tbsp'),('flour','1 cup'),('rolled oats','1/2 cup')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Cheesy Broccoli Bites', 'Hidden-veg finger food.', 'snack', array['toddlers','kids']::text[], 25, 12, '🥦', array['Steam and finely chop broccoli.','Mix with egg, cheddar and oats.','Shape and bake 15 min.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('broccoli','1 cup'),('eggs','1'),('cheddar cheese','1/2 cup'),('rolled oats','1/3 cup')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Sweet Potato Puree', 'Smooth first food (6 months+).', 'lunch', array['infants']::text[], 20, 4, '🍠', array['Peel and cube sweet potato.','Steam until very soft.','Blend with water or breast milk to a smooth puree.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('sweet potato','1')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Avocado Banana Mash', 'No-cook creamy mash (6 months+).', 'breakfast', array['infants','toddlers']::text[], 3, 1, '🥑', array['Mash ripe avocado and banana together until smooth.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('avocado','1/2'),('bananas','1/2')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Pear & Oat Porridge', 'Gentle porridge for little ones (7 months+).', 'breakfast', array['infants','toddlers']::text[], 10, 2, '🍐', array['Cook oats in milk until soft.','Stir in grated pear.','Blend smooth for younger babies.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('rolled oats','1/4 cup'),('milk','1/2 cup'),('pears','1')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Pea & Carrot Puree', 'Bright veggie puree (6 months+).', 'dinner', array['infants']::text[], 15, 4, '🥕', array['Steam carrots until tender, add peas for the last 3 minutes.','Blend until smooth.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('carrots','2'),('peas','1/2 cup')) v(name, qty) join public.ingredients i on i.name = v.name;

with r as (
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps)
  values ('Mango Lentil Mash', 'Iron-rich savory-sweet (8 months+).', 'lunch', array['infants','toddlers']::text[], 25, 4, '🥭', array['Simmer lentils until very soft.','Blend with ripe mango.']::text[]) returning id
)
insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
select r.id, i.id, nullif(v.qty, '') from r, (values ('lentils','1/4 cup'),('mango','1/2')) v(name, qty) join public.ingredients i on i.name = v.name;

