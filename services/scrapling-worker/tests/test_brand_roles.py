from brand_style import roles


def test_heading_and_body_come_from_the_rules_that_name_them():
    css = "body{font-family:'Lato',Arial,sans-serif} h1,h2{font-family:'Playfair Display',serif} p{font-family:Lato}"
    assert roles(css) == {"heading": "Playfair Display", "body": "Lato"}


def test_a_role_the_css_does_not_name_stays_empty():
    assert roles("body{font-family:Inter}") == {"heading": None, "body": "Inter"}
    assert roles("h2{font-family:Oswald}") == {"heading": "Oswald", "body": None}
    assert roles("") == {"heading": None, "body": None}


def test_variables_and_generic_families_are_never_reported():
    assert roles("h1{font-family:var(--font-heading)} body{font-family:system-ui,sans-serif}") == {"heading": None, "body": None}


def test_media_query_rules_and_heading_classes_count():
    css = "@media (min-width:600px){.hero-title{font-family:'Bebas Neue'}} html{font-family:'Open Sans'}"
    assert roles(css) == {"heading": "Bebas Neue", "body": "Open Sans"}


from brand_style import role_styles


def test_weight_and_style_come_from_the_rules_that_state_them():
    css = "h1,h2{font-family:Oswald;font-weight:700;font-style:italic} body{font-weight:400} p{font-style:normal}"
    assert role_styles(css) == {"heading_weight": 700, "body_weight": 400, "heading_style": "italic", "body_style": "normal"}


def test_keywords_map_and_relative_or_variable_weights_are_not_reported():
    assert role_styles("h1{font-weight:bold} body{font-weight:normal}")["heading_weight"] == 700
    assert role_styles("h1{font-weight:bolder} body{font-weight:var(--w)} p{font-weight:450}") == {
        "heading_weight": None, "body_weight": None, "heading_style": None, "body_style": None}


def test_a_role_with_no_rule_stays_empty_and_the_commonest_value_wins():
    assert role_styles("")["heading_weight"] is None
    css = "h1{font-weight:600} h2{font-weight:600} h3{font-weight:800}"
    assert role_styles(css)["heading_weight"] == 600
    assert role_styles(".card-title{font-weight:300}")["heading_weight"] == 300
