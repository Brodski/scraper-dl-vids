
locals {
  arn_parts = split(":", aws_api_gateway_rest_api.api_gw_rest.execution_arn)
  region    = local.arn_parts[3]
  api_id    = local.arn_parts[5]
  origin_id = "${var.ENV}-bski-origin-id"
  cache_30min       = ( var.ENV == "dev"  ? 200 :
                        var.ENV == "prod" ? 1800 : "default_value" )
  cache_1day        = ( var.ENV == "dev"  ? 300 :                     # 5 minutes
                        var.ENV == "prod" ? 86400 : "default_value" ) # 1 days
  cache_2month_long = ( var.ENV == "dev"  ? 600 :                     # 10 minutes
                        var.ENV == "prod" ? 5184000 : "default_value" ) # 60 days
}

### CLOUDFRONT LAMBDA
### CLOUDFRONT LAMBDA
### CLOUDFRONT LAMBDA
### CLOUDFRONT LAMBDA
resource "aws_cloudfront_distribution" "lambda_distribution" {
  enabled = true
  aliases = local.website_name
  comment = join(", ", local.website_name)
  viewer_certificate {
    acm_certificate_arn = var.sensitive_info.r53_acm_certificate_arn
    ssl_support_method  = "sni-only"
  }
  origin {
    domain_name = "${local.api_id}.execute-api.${local.region}.amazonaws.com" # 105dijzxb4.execute-api.us-east-1.amazonaws.com
    origin_id   = local.origin_id
    origin_path = "/v1"
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1", "TLSv1.1", "TLSv1.2"]
    }
  }
  ####################################################################################################################
  #
  # Good condition table:  https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html
  # docs: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-web-values-specify.html
  #
  #
  # CACHE BTW ---> /iDontFront-app.js .... stale-while-revalidate=86400
  #
  #####################################################################################################################
  default_cache_behavior {
    allowed_methods  = ["GET", "HEAD", "OPTIONS"]
    cached_methods   = ["GET", "HEAD", "OPTIONS"]
    target_origin_id = local.origin_id

    default_ttl = local.cache_2month_long                      # 1 days - applies when origin does not add HTTP headers _
    max_ttl     = local.cache_2month_long + local.cache_1day   # 1 days - applies when origin adds headers: Cache-Control max-age, Cache-Control, ect ..... https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html#stale-while-revalidate
    min_ttl     = 0                                            # 0 minute - 0 acts differently then greater than 0. (0 is like a null, does diff things)

    viewer_protocol_policy = "redirect-to-https"
    compress = true # compress when header: `Accept-Encoding: gzip`

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.url_rewrite_function.arn
    }
    forwarded_values { 
      # headers that are forwarded: Host, X-Amz-Cf-Id, X-Forwarded-For, User-Agent, and Via
      query_string = false
      cookies {
        forward = "none" 
      }
    }
  }

  ####################################################
  # STATIC CACHE                                     #
  #                                                  #
  # ORDER MATTERS THIS MUST BE ABOVE /channel/*      #
  ####################################################
  # Cache behavior with precedence 0
  ordered_cache_behavior {
    path_pattern           = "/channel/*/*"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD", "OPTIONS"]
    viewer_protocol_policy = "redirect-to-https"
    compress               = true
    target_origin_id       = local.origin_id

    default_ttl = local.cache_2month_long
    max_ttl     = local.cache_2month_long + local.cache_1day
    min_ttl     = 0

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.url_rewrite_function.arn
    }

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }

  ###############
  #  CHANNEL/*  #
  ###############
  ordered_cache_behavior {
    path_pattern           = "/channel/*"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD", "OPTIONS"]
    viewer_protocol_policy = "redirect-to-https"
    compress               = true
    target_origin_id       = local.origin_id

    default_ttl = local.cache_30min
    max_ttl     = local.cache_30min + local.cache_1day
    min_ttl     = 0

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.url_rewrite_function.arn
    }

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }

  ##################
  # HOMEPAGE CACHE #
  ##################
  ordered_cache_behavior {
    path_pattern           = "/"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD", "OPTIONS"]
    viewer_protocol_policy = "redirect-to-https"
    compress               = true
    target_origin_id       = local.origin_id

    default_ttl = local.cache_30min
    max_ttl     = local.cache_30min + local.cache_1day
    min_ttl     = 0

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }

  # Cache sitemap
  ordered_cache_behavior {
    path_pattern           = "/sitemap.xml"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD", "OPTIONS"]
    viewer_protocol_policy = "redirect-to-https"
    compress               = true
    target_origin_id       = local.origin_id

    default_ttl = local.cache_1day
    max_ttl     = local.cache_1day + local.cache_30min
    min_ttl     = 0

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }





  custom_error_response {
    error_code            = 404
    error_caching_min_ttl = 600  # Cache the 400 response for 5 minutes
  }
  custom_error_response {
    error_code            = 500
    error_caching_min_ttl = 600
  }

  custom_error_response {
    error_code            = 502
    error_caching_min_ttl = 600
  }

  custom_error_response {
    error_code            = 503
    error_caching_min_ttl = 600
  }

  custom_error_response {
    error_code            = 504
    error_caching_min_ttl = 600
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
}

resource "aws_cloudfront_function" "url_rewrite_function" {
  name    = "url-rewrite-function-${var.ENV}"
  runtime = "cloudfront-js-2.0"
  comment = "redirect page paths to the homepage"
  publish = true

  # Viewer-request responses are not cached by CloudFront. no-store keeps browsers from keeping the 302.
  # https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/function-code-choose-purpose.html
  code = <<EOF
function handler(event) {
    var request = event.request;
    var uri = request.uri;
    var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

    if (host === 'twitchtranscripts.com') {
        return redirectTo('https://www.twitchtranscripts.com/');
    }
    if (uri === '/' || uri === '/robots.txt' || uri === '/ads.txt' || isStaticAsset(uri)) {
        return request;
    }
    return redirectTo(host ? ('https://' + host + '/') : '/');
}

function redirectTo(location) {
    return {
        statusCode: 302,
        statusDescription: 'Found',
        headers: {
            'location': { value: location },
            'cache-control': { value: 'no-store' }
        }
    };
}

function isStaticAsset(uri) {
    var slash = uri.lastIndexOf('/');
    var dot = uri.lastIndexOf('.');
    if (dot <= slash) {
        return false;
    }
    var ext = uri.substring(dot + 1).toLowerCase();
    var staticExts = {
        'css': true,
        'js': true,
        'mjs': true,
        'map': true,
        'ico': true,
        'png': true,
        'jpg': true,
        'jpeg': true,
        'gif': true,
        'svg': true,
        'webp': true,
        'avif': true,
        'woff': true,
        'woff2': true,
        'ttf': true,
        'otf': true,
        'eot': true
    };
    return staticExts[ext] === true;
}
EOF
}
# resource "aws_route53_record" "lambda_record" {
#   depends_on = [ aws_cloudfront_distribution.lambda_distribution ]
#   zone_id = var.sensitive_info.r53_route_id
#   name    = local.website_name
#   type    = "A"
#   alias {
#     name                   = aws_cloudfront_distribution.lambda_distribution.domain_name
#     zone_id                = aws_cloudfront_distribution.lambda_distribution.hosted_zone_id
#     evaluate_target_health = false
#   }
# }