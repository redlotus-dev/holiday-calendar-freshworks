"""English holiday name -> (Portuguese, Spanish), for the countries the
`holidays` package does not translate. Anything missing here shows in English."""
NAMES = {}
for line in """
New Year's Day|Ano-Novo|Año Nuevo
New Year Holidays|Feriado de Ano-Novo|Feriado de Año Nuevo
New Year's Eve|Véspera de Ano-Novo|Víspera de Año Nuevo
Day after New Year's Day|Dia seguinte ao Ano-Novo|Día siguiente a Año Nuevo
Christmas Day|Natal|Navidad
Christmas Eve|Véspera de Natal|Nochebuena
Second Day of Christmas|Segundo dia de Natal|Segundo día de Navidad
Day After Christmas|Dia seguinte ao Natal|Día siguiente a Navidad
Orthodox Christmas Day|Natal ortodoxo|Navidad ortodoxa
Catholic Christmas Day|Natal católico|Navidad católica
Saint Stephen's Day|Dia de Santo Estêvão|Día de San Esteban
Labor Day|Dia do Trabalho|Día del Trabajo
Workers' Day|Dia do Trabalhador|Día del Trabajador
Worker's Day|Dia do Trabalhador|Día del Trabajador
International Labor Day|Dia Internacional do Trabalho|Día Internacional del Trabajo
International Workers' Day|Dia Internacional do Trabalhador|Día Internacional del Trabajador
International Worker's Day|Dia Internacional do Trabalhador|Día Internacional del Trabajador
May Day|1º de maio|1 de mayo
May Holidays|Feriados de maio|Feriados de mayo
Maundy Thursday|Quinta-feira Santa|Jueves Santo
Good Friday|Sexta-feira Santa|Viernes Santo
Holy Saturday|Sábado de Aleluia|Sábado Santo
Easter Saturday|Sábado de Aleluia|Sábado Santo
Easter|Páscoa|Pascua
Easter Sunday|Domingo de Páscoa|Domingo de Pascua
Easter Monday|Segunda-feira de Páscoa|Lunes de Pascua
Easter Tuesday|Terça-feira de Páscoa|Martes de Pascua
Catholic Easter|Páscoa católica|Pascua católica
Orthodox Easter|Páscoa ortodoxa|Pascua ortodoxa
Ascension Day|Ascensão do Senhor|Ascensión del Señor
Pentecost|Pentecostes|Pentecostés
Pentecost Monday|Segunda-feira de Pentecostes|Lunes de Pentecostés
Corpus Christi|Corpus Christi|Corpus Christi
Assumption Day|Assunção de Nossa Senhora|Asunción de la Virgen
Immaculate Conception|Imaculada Conceição|Inmaculada Concepción
Epiphany|Dia de Reis|Epifanía
All Saints' Day|Todos os Santos|Todos los Santos
All Souls' Day|Finados|Día de los Difuntos
Saint Joseph's Day|Dia de São José|Día de San José
Saint Peter and Saint Paul's Day|São Pedro e São Paulo|San Pedro y San Pablo
Saints Cyril and Methodius Day|São Cirilo e São Metódio|San Cirilo y San Metodio
Ash Wednesday|Quarta-feira de Cinzas|Miércoles de Ceniza
Carnival|Carnaval|Carnaval
Carnival Day|Carnaval|Carnaval
Carnival Monday|Segunda-feira de Carnaval|Lunes de Carnaval
Carnival Tuesday|Terça-feira de Carnaval|Martes de Carnaval
Eid al-Fitr|Eid al-Fitr (fim do Ramadã)|Eid al-Fitr (fin del Ramadán)
Eid al-Fitr Holiday|Feriado de Eid al-Fitr|Feriado de Eid al-Fitr
Eid al-Adha|Eid al-Adha (Festa do Sacrifício)|Eid al-Adha (Fiesta del Sacrificio)
Eid al-Adha Holiday|Feriado de Eid al-Adha|Feriado de Eid al-Adha
Prophet's Birthday|Nascimento do Profeta Maomé|Nacimiento del Profeta Mahoma
Prophet Muhammad's Birthday|Nascimento do Profeta Maomé|Nacimiento del Profeta Mahoma
Islamic New Year|Ano-Novo islâmico|Año Nuevo islámico
Day of Arafah|Dia de Arafah|Día de Arafah
First Day of Ramadan|Primeiro dia do Ramadã|Primer día del Ramadán
Independence Day|Dia da Independência|Día de la Independencia
National Independence Day|Dia da Independência Nacional|Día de la Independencia Nacional
Proclamation of Independence Day|Proclamação da Independência|Proclamación de la Independencia
National Day|Dia Nacional|Día Nacional
National Unity Day|Dia da Unidade Nacional|Día de la Unidad Nacional
National Flag Day|Dia da Bandeira|Día de la Bandera
National Youth Day|Dia Nacional da Juventude|Día Nacional de la Juventud
National Heroes Day|Dia dos Heróis Nacionais|Día de los Héroes Nacionales
National Heroes' Day|Dia dos Heróis Nacionais|Día de los Héroes Nacionales
Constitution Day|Dia da Constituição|Día de la Constitución
Republic Day|Dia da República|Día de la República
Victory Day|Dia da Vitória|Día de la Victoria
Liberation Day|Dia da Libertação|Día de la Liberación
Emancipation Day|Dia da Emancipação|Día de la Emancipación
Abolition of Slavery|Abolição da Escravidão|Abolición de la Esclavitud
Revolution Day|Dia da Revolução|Día de la Revolución
Unity Day|Dia da Unidade|Día de la Unidad
Armistice Day|Dia do Armistício|Día del Armisticio
Remembrance Day|Dia da Lembrança|Día del Recuerdo
Martyrs' Day|Dia dos Mártires|Día de los Mártires
Armed Forces Day|Dia das Forças Armadas|Día de las Fuerzas Armadas
Army Day|Dia do Exército|Día del Ejército
Women's Day|Dia da Mulher|Día de la Mujer
International Women's Day|Dia Internacional da Mulher|Día Internacional de la Mujer
Mother's Day|Dia das Mães|Día de la Madre
Father's Day|Dia dos Pais|Día del Padre
Children's Day|Dia das Crianças|Día del Niño
Youth Day|Dia da Juventude|Día de la Juventud
Family Day|Dia da Família|Día de la Familia
Thanksgiving Day|Dia de Ação de Graças|Día de Acción de Gracias
King's Birthday|Aniversário do Rei|Cumpleaños del Rey
King's Day|Dia do Rei|Día del Rey
Martin Luther King Jr. Day|Dia de Martin Luther King Jr.|Día de Martin Luther King Jr.
Washington's Birthday|Aniversário de Washington|Natalicio de Washington
Veterans Day|Dia dos Veteranos|Día de los Veteranos
Chinese New Year|Ano-Novo chinês|Año Nuevo chino
Chinese New Year (Spring Festival)|Ano-Novo chinês|Año Nuevo chino
Chinese New Year's Eve|Véspera do Ano-Novo chinês|Víspera del Año Nuevo chino
Lunar New Year|Ano-Novo lunar|Año Nuevo lunar
Spring Festival|Festival da Primavera|Festival de Primavera
Africa Day|Dia da África|Día de África
Europe Day|Dia da Europa|Día de Europa
United Nations Day|Dia das Nações Unidas|Día de las Naciones Unidas
Bank Holiday|Feriado bancário|Feriado bancario
""".strip().splitlines():
    en, pt, es = line.split("|")
    NAMES[en] = {"pt": pt, "es": es}
