import { TaxonomyDataset } from '../types/taxonomy';

/**
 * 100% SYNTHETIC SAMPLE DATASET FOR DEMO & PUBLIC DEPLOYMENT.
 * Contains ZERO proprietary / company-specific taxonomy labels, rules, or product lists.
 * Analysts should import their own local taxonomy JSON & PDF from disk via IndexedDB.
 */
export const SYNTHETIC_SAMPLE_TAXONOMY: TaxonomyDataset = {
  schema_version: '1.0.0',
  source_metadata: {
    source_file: 'synthetic_demo_taxonomy.json',
    source_sha256: 'synthetic-demo-v1-no-internal-data',
    extracted_at: '2026-01-01T00:00:00Z',
    total_pages: 4,
    parser_version: '1.0.0',
    is_synthetic_sample: true,
    notes:
      'Bộ dữ liệu mẫu tổng hợp dùng để minh họa tính năng công cụ. Không chứa dữ liệu nội bộ thực tế.',
  },
  section_notes: [
    {
      roman: 'I',
      title: 'ĐỒ UỐNG MẪU (DEMO BEVERAGES) - 4 NHÓM',
      macro_category: 'Đồ uống',
      note: 'Ưu tiên kiểm tra theo thứ tự (1) → (4). Không match từ "nước" hoặc "sữa" đứng một mình.',
      source_page: 1,
    },
    {
      roman: 'II',
      title: 'THỰC PHẨM MẪU (DEMO FOOD) - 4 NHÓM',
      macro_category: 'Thực phẩm',
      note: 'Phân biệt món ăn chế biến sẵn và nguyên liệu đóng gói.',
      source_page: 2,
    },
    {
      roman: 'III',
      title: 'CHĂM SÓC CÁ NHÂN MẪU (DEMO PERSONAL CARE) - 4 NHÓM',
      macro_category: 'Chăm sóc cá nhân',
      note: 'Match theo thứ tự ưu tiên (1) → (4). Không match "kem", "dầu", "sữa" đứng một mình.',
      source_page: 3,
    },
    {
      roman: 'IV',
      title: 'GIA DỤNG & VĂN PHÒNG MẪU (DEMO HOME & OFFICE) - 4 NHÓM',
      macro_category: 'Gia dụng & VP',
      note: 'Phân biệt hóa chất gia dụng và sản phẩm chăm sóc cơ thể.',
      source_page: 4,
    },
  ],
  labels: [
    {
      label_id: 'DEMO_BEV_COFFEE',
      stt_raw: '1',
      macro_category: 'Đồ uống',
      macro_category_raw: 'Đồ uống',
      canonical_name: 'Cà phê',
      representative_products: [
        'Cà phê đen đá',
        'Cà phê sữa đá',
        'Bạc xỉu',
        'Latte nóng',
        'Americano đá',
        'Cappuccino',
      ],
      representative_products_raw:
        'Cà phê đen đá, Cà phê sữa đá, Bạc xỉu, Latte nóng, Americano đá, Cappuccino',
      extraction_rule:
        'Ưu tiên (1): Nhận diện đồ uống nền cà phê (cà phê, espresso, latte, bạc xỉu). Ưu tiên ngữ cảnh quán cà phê như Demo Coffee House.',
      source_pages: [1],
      section_roman: 'I',
    },
    {
      label_id: 'DEMO_BEV_MILK_TEA',
      stt_raw: '2',
      macro_category: 'Đồ uống',
      macro_category_raw: 'Đồ uống',
      canonical_name: 'Trà sữa',
      representative_products: [
        'Trà sữa trân châu đường đen',
        'Trà sữa ô long',
        'Trà sữa matcha',
        'Sữa tươi trân châu',
      ],
      representative_products_raw:
        'Trà sữa trân châu đường đen, Trà sữa ô long, Trà sữa matcha, Sữa tươi trân châu',
      extraction_rule:
        'Ưu tiên (2): Đồ uống trà pha sữa hoặc sữa tươi có topping trân châu. Không nhầm với trà nguyên vị không sữa.',
      source_pages: [1],
      section_roman: 'I',
    },
    {
      label_id: 'DEMO_BEV_BOTTLED_WATER',
      stt_raw: '3',
      macro_category: 'Đồ uống',
      macro_category_raw: 'Đồ uống',
      canonical_name: 'Nước suối / Nước khoáng',
      representative_products: [
        'Nước suối tinh khiết',
        'Nước khoáng thiên nhiên',
        'Nước ion kiềm đóng chai',
        'Nước lọc đóng chai',
      ],
      representative_products_raw:
        'Nước suối tinh khiết, Nước khoáng thiên nhiên, Nước ion kiềm đóng chai, Nước lọc đóng chai',
      extraction_rule:
        'Ưu tiên (3): Nước lọc/nước khoáng đóng chai. Không nhận "nước" đứng một mình. "Nước tẩy trang" → DEMO_PC_MAKEUP_REMOVER.',
      source_pages: [1],
      section_roman: 'I',
    },
    {
      label_id: 'DEMO_BEV_SODA',
      stt_raw: '4',
      macro_category: 'Đồ uống',
      macro_category_raw: 'Đồ uống',
      canonical_name: 'Nước ngọt có ga',
      representative_products: [
        'Nước ngọt vị cola',
        'Nước ngọt hương cam',
        'Nước ngọt chanh có ga',
        'Soda lon',
      ],
      representative_products_raw:
        'Nước ngọt vị cola, Nước ngọt hương cam, Nước ngọt chanh có ga, Soda lon',
      extraction_rule: 'Ưu tiên (4): Đồ uống giải khát có ga đóng lon/chai.',
      source_pages: [1],
      section_roman: 'I',
    },
    {
      label_id: 'DEMO_FOOD_NOODLES',
      stt_raw: '5',
      macro_category: 'Thực phẩm',
      macro_category_raw: 'Thực phẩm',
      canonical_name: 'Mì ăn liền & Mì sợi',
      representative_products: [
        'Mì tôm chua cay',
        'Mì ly ăn liền',
        'Mì xào bò',
        'Mì trộn tương đen',
      ],
      representative_products_raw:
        'Mì tôm chua cay, Mì ly ăn liền, Mì xào bò, Mì trộn tương đen',
      extraction_rule:
        'Nhận diện sản phẩm mì sợi hoặc mì gói. Phân biệt với "Bánh mì" → DEMO_FOOD_BAKERY.',
      source_pages: [2],
      section_roman: 'II',
    },
    {
      label_id: 'DEMO_FOOD_BAKERY',
      stt_raw: '6',
      macro_category: 'Thực phẩm',
      macro_category_raw: 'Thực phẩm',
      canonical_name: 'Bánh mì & Bánh tươi',
      representative_products: [
        'Bánh mì thịt nguội',
        'Bánh mì pate trứng',
        'Bánh mì que cay',
        'Bánh mì sandwich lát',
      ],
      representative_products_raw:
        'Bánh mì thịt nguội, Bánh mì pate trứng, Bánh mì que cay, Bánh mì sandwich lát',
      extraction_rule:
        'Các loại bánh mì ăn nhanh và bánh mì ổ/lát. Không nhầm với "bánh quy" → DEMO_FOOD_SNACKS.',
      source_pages: [2],
      section_roman: 'II',
    },
    {
      label_id: 'DEMO_FOOD_SNACKS',
      stt_raw: '7',
      macro_category: 'Thực phẩm',
      macro_category_raw: 'Thực phẩm',
      canonical_name: 'Bánh kẹo & Ăn vặt',
      representative_products: [
        'Bánh quy bơ',
        'Snack khoai tây vị phô mai',
        'Bánh tráng trộn',
        'Kẹo dẻo trái cây',
        'Socola sữa thanh',
      ],
      representative_products_raw:
        'Bánh quy bơ, Snack khoai tây vị phô mai, Bánh tráng trộn, Kẹo dẻo trái cây, Socola sữa thanh',
      extraction_rule:
        'Đồ ăn vặt đóng gói khô. Lưu ý: "Khoai tây chiên nóng" thuộc món ăn nhanh chứ không thuộc snack đóng gói.',
      source_pages: [2],
      section_roman: 'II',
    },
    {
      label_id: 'DEMO_FOOD_CONDIMENTS',
      stt_raw: '8',
      macro_category: 'Thực phẩm',
      macro_category_raw: 'Thực phẩm',
      canonical_name: 'Gia vị & Nước chấm',
      representative_products: [
        'Nước mắm cốt cá cơm',
        'Tương ớt chai',
        'Dầu ăn thực vật',
        'Muối tinh i-ốt',
        'Đường trắng tinh luyện',
      ],
      representative_products_raw:
        'Nước mắm cốt cá cơm, Tương ớt chai, Dầu ăn thực vật, Muối tinh i-ốt, Đường trắng tinh luyện',
      extraction_rule:
        'Gia vị nấu nướng và nước chấm siêu thị. Không nhầm "dầu gội" → DEMO_PC_HAIR_CARE.',
      source_pages: [2],
      section_roman: 'II',
    },
    {
      label_id: 'DEMO_PC_MAKEUP_REMOVER',
      stt_raw: '9',
      macro_category: 'Chăm sóc cá nhân',
      macro_category_raw: 'Chăm sóc cá nhân',
      canonical_name: 'Tẩy trang',
      representative_products: [
        'Nước tẩy trang dịu nhẹ',
        'Nước tẩy trang micellar',
        'Dầu tẩy trang làm sạch sâu',
        'Sáp tẩy trang',
      ],
      representative_products_raw:
        'Nước tẩy trang dịu nhẹ, Nước tẩy trang micellar, Dầu tẩy trang làm sạch sâu, Sáp tẩy trang',
      extraction_rule:
        'Ưu tiên (1): Gộp nước tẩy trang, dầu tẩy trang, sáp tẩy trang. "Bông tẩy trang" thuộc dụng cụ chứ không gộp vào dung dịch.',
      source_pages: [3],
      section_roman: 'III',
    },
    {
      label_id: 'DEMO_PC_CLEANSER',
      stt_raw: '10',
      macro_category: 'Chăm sóc cá nhân',
      macro_category_raw: 'Chăm sóc cá nhân',
      canonical_name: 'Sữa rửa mặt',
      representative_products: [
        'Sữa rửa mặt tạo bọt',
        'Gel rửa mặt cho da dầu',
        'Kem rửa mặt làm sạch',
        'Sữa rửa mặt dịu nhẹ không xà phòng',
      ],
      representative_products_raw:
        'Sữa rửa mặt tạo bọt, Gel rửa mặt cho da dầu, Kem rửa mặt làm sạch, Sữa rửa mặt dịu nhẹ không xà phòng',
      extraction_rule:
        'Ưu tiên (2): Gộp sữa/gel/kem rửa mặt. Không nhận "sữa" hoặc "kem" đứng một mình.',
      source_pages: [3],
      section_roman: 'III',
    },
    {
      label_id: 'DEMO_PC_SUNSCREEN',
      stt_raw: '11',
      macro_category: 'Chăm sóc cá nhân',
      macro_category_raw: 'Chăm sóc cá nhân',
      canonical_name: 'Chống nắng',
      representative_products: [
        'Kem chống nắng SPF50',
        'Sữa chống nắng kiềm dầu',
        'Gel chống nắng nâng tông',
        'Xịt chống nắng toàn thân',
      ],
      representative_products_raw:
        'Kem chống nắng SPF50, Sữa chống nắng kiềm dầu, Gel chống nắng nâng tông, Xịt chống nắng toàn thân',
      extraction_rule:
        'Ưu tiên (3): Sản phẩm có "chống nắng" đều vào nhóm này, kể cả "kem dưỡng chống nắng".',
      source_pages: [3],
      section_roman: 'III',
    },
    {
      label_id: 'DEMO_PC_HAIR_CARE',
      stt_raw: '12',
      macro_category: 'Chăm sóc cá nhân',
      macro_category_raw: 'Chăm sóc cá nhân',
      canonical_name: 'Chăm sóc tóc',
      representative_products: [
        'Dầu gội sạch gàu',
        'Dầu xả mượt tóc',
        'Dầu gội xả 2in1',
        'Kem ủ phục hồi tóc',
      ],
      representative_products_raw:
        'Dầu gội sạch gàu, Dầu xả mượt tóc, Dầu gội xả 2in1, Kem ủ phục hồi tóc',
      extraction_rule:
        'Ưu tiên (4): "Dầu ăn" → DEMO_FOOD_CONDIMENTS, "nước xả vải" → DEMO_HOME_LAUNDRY.',
      source_pages: [3],
      section_roman: 'III',
    },
    {
      label_id: 'DEMO_HOME_LAUNDRY',
      stt_raw: '13',
      macro_category: 'Gia dụng & VP',
      macro_category_raw: 'Gia dụng & VP',
      canonical_name: 'Giặt xả quần áo',
      representative_products: [
        'Nước giặt cửa trước',
        'Bột giặt quần áo',
        'Nước xả vải hương hoa',
        'Viên giặt xả 2in1',
      ],
      representative_products_raw:
        'Nước giặt cửa trước, Bột giặt quần áo, Nước xả vải hương hoa, Viên giặt xả 2in1',
      extraction_rule:
        'Hóa phẩm giặt giũ quần áo gia đình. Phân biệt với "dầu xả tóc" → DEMO_PC_HAIR_CARE.',
      source_pages: [4],
      section_roman: 'IV',
    },
    {
      label_id: 'DEMO_HOME_DISHWASH',
      stt_raw: '14',
      macro_category: 'Gia dụng & VP',
      macro_category_raw: 'Gia dụng & VP',
      canonical_name: 'Nước rửa chén',
      representative_products: [
        'Nước rửa chén hương chanh',
        'Nước rửa bát dịu nhẹ',
        'Gel rửa chén máy',
      ],
      representative_products_raw:
        'Nước rửa chén hương chanh, Nước rửa bát dịu nhẹ, Gel rửa chén máy',
      extraction_rule:
        'Chỉ nhận sản phẩm rửa chén/bát. Không nhầm với "nước lau sàn" → DEMO_HOME_CLEANER.',
      source_pages: [4],
      section_roman: 'IV',
    },
    {
      label_id: 'DEMO_HOME_CLEANER',
      stt_raw: '15',
      macro_category: 'Gia dụng & VP',
      macro_category_raw: 'Gia dụng & VP',
      canonical_name: 'Nước lau sàn & Vệ sinh nhà',
      representative_products: [
        'Nước lau sàn hương sả chanh',
        'Nước lau kính đa năng',
        'Dung dịch tẩy rửa nhà tắm',
      ],
      representative_products_raw:
        'Nước lau sàn hương sả chanh, Nước lau kính đa năng, Dung dịch tẩy rửa nhà tắm',
      extraction_rule:
        'Phải xác định là hóa chất vệ sinh nhà cửa, không dùng cho da hoặc y tế.',
      source_pages: [4],
      section_roman: 'IV',
    },
    {
      label_id: 'DEMO_OFFICE_PAPER',
      stt_raw: '16',
      macro_category: 'Gia dụng & VP',
      macro_category_raw: 'Gia dụng & VP',
      canonical_name: 'Giấy in & Văn phòng phẩm',
      representative_products: [
        'Giấy in A4 70gsm',
        'Giấy photocopy A3',
        'Bút bi văn phòng',
        'Băng keo trong đóng gói',
      ],
      representative_products_raw:
        'Giấy in A4 70gsm, Giấy photocopy A3, Bút bi văn phòng, Băng keo trong đóng gói',
      extraction_rule: '',
      source_pages: [4],
      section_roman: 'IV',
      parse_warnings: ['missing_extraction_rule'],
    },
  ],
};
